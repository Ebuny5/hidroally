import { maySendWelcome } from "./eligibility.ts";
import { welcomeEmailHtml } from "./template.ts";
import { unsubscribePageUrl, unsubscribeToken } from "../_shared/unsubscribeToken.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { getRequestUser } from "../_shared/requireUser.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { Resend } from "npm:resend";

const RESEND_API_KEY = Deno.env.get("RESEND_API_KEY");
const resend = new Resend(RESEND_API_KEY);

const FROM_EMAIL = Deno.env.get("WELCOME_EMAIL_FROM") || "HidroAlly <hello@hidroally.com>";

serve(async (req) => {
  const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const hookSecret = Deno.env.get('WELCOME_EMAIL_HOOK_SECRET');
  const isHook = !!hookSecret && req.headers.get('x-hook-secret') === hookSecret;
  const caller = isHook ? null : await getRequestUser(req);
  if (!isHook && !caller) return json({ error: 'Unauthorized' }, 401);
  try {
    const payload = await req.json();
    const userId = isHook ? payload?.record?.id : caller?.id;
    if (typeof userId !== 'string' || !/^[0-9a-f-]{36}$/i.test(userId)) return json({ error: 'Invalid account' }, 400);
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key || !RESEND_API_KEY) return json({ error: 'Email service is unavailable' }, 503);
    const admin = createClient(url, key);
    const { data: account, error: accountError } = await admin.auth.admin.getUserById(userId);
    if (accountError || !account.user?.email) return json({ error: 'Account not found' }, 404);
    const { data: delivery, error: readError } = await admin.from('welcome_email_deliveries').select('status').eq('user_id', userId).maybeSingle();
    if (readError) return json({ error: 'Unable to check welcome delivery' }, 503);
    if (!maySendWelcome(!!account.user.email_confirmed_at, delivery?.status)) return json({ success: true, skipped: true });
    // Atomic claim prevents concurrent OAuth callbacks, verification tabs, and retries from sending twice.
    const { data: claim, error: claimError } = await admin.from('welcome_email_deliveries').update({ status: 'sending', updated_at: new Date().toISOString() }).eq('user_id', userId).eq('status', 'pending').select('user_id').maybeSingle();
    if (claimError) return json({ error: 'Unable to reserve welcome delivery' }, 503);
    if (!claim) return json({ success: true, skipped: true });
    const token = await unsubscribeToken(userId, key);
    const html = welcomeEmailHtml(unsubscribePageUrl(userId, token), new Date().getUTCFullYear());
    // Lets mail apps show their own one-tap Unsubscribe beside the sender's name.
    const headers = { 'List-Unsubscribe': `<${url}/functions/v1/email-unsubscribe?u=${userId}&t=${token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
    const { error } = await resend.emails.send({ from: FROM_EMAIL, to: [account.user.email], subject: 'Welcome to HidroAlly', html, headers }, { idempotencyKey: `welcome/${userId}` });
    if (error) {
      await admin.from('welcome_email_deliveries').update({ status: 'pending', updated_at: new Date().toISOString() }).eq('user_id', userId).eq('status', 'sending');
      return json({ error: 'Welcome delivery failed' }, 502);
    }
    const { error: saveError } = await admin.from('welcome_email_deliveries').update({ status: 'sent', sent_at: new Date().toISOString(), updated_at: new Date().toISOString() }).eq('user_id', userId).eq('status', 'sending');
    if (saveError) return json({ error: 'Unable to finalize welcome delivery' }, 503);
    return json({ success: true });
  } catch {
    // An ambiguous provider/network failure leaves the claim locked rather than risk sending a duplicate.
    return json({ error: 'Unable to process welcome delivery' }, 500);
  }
});
