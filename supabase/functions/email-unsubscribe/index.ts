import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { validUnsubscribeToken } from '../_shared/unsubscribeToken.ts';

// Reached from the Unsubscribe link in HidroAlly emails, without sign-in: the signed
// link is the proof. It only records the email choice and never returns account data.
const Input = z.object({
  u: z.string().uuid(),
  t: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
  action: z.enum(['unsubscribe', 'resubscribe']).default('unsubscribe'),
});

Deno.serve(async (req) => {
  const json = (body: object, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  try {
    const query = new URL(req.url).searchParams;
    let body: Record<string, unknown> = {};
    // Mail apps' one-tap unsubscribe posts a form, with the signed values in the address.
    if ((req.headers.get('content-type') || '').includes('application/json')) {
      const parsedBody = await req.json().catch(() => null);
      if (parsedBody && typeof parsedBody === 'object') body = parsedBody as Record<string, unknown>;
    }
    const parsed = Input.safeParse({
      u: body.u ?? query.get('u') ?? undefined,
      t: body.t ?? query.get('t') ?? undefined,
      action: body.action ?? undefined,
    });
    if (!parsed.success) return json({ error: 'This link is not valid' }, 400);
    const { u, t, action } = parsed.data;
    const url = Deno.env.get('SUPABASE_URL');
    const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if (!url || !key) return json({ error: 'Service is unavailable' }, 503);
    if (!(await validUnsubscribeToken(u, t, key))) return json({ error: 'This link is not valid' }, 400);
    const admin = createClient(url, key);
    const { error } = action === 'resubscribe'
      ? await admin.from('email_unsubscribes').delete().eq('user_id', u)
      : await admin.from('email_unsubscribes').upsert({ user_id: u, unsubscribed_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) return json({ error: 'Unable to save your choice' }, 503);
    return json({ success: true, subscribed: action === 'resubscribe' });
  } catch {
    return json({ error: 'Unable to save your choice' }, 500);
  }
});
