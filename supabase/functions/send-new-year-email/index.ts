import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { Resend } from 'npm:resend';
import { z } from 'npm:zod@3';
import { messageEmailHtml } from '../_shared/emailLayout.ts';
import { NEW_YEAR_2027_EMAIL } from '../_shared/newYearEmail.ts';
import { unsubscribePageUrl, unsubscribeToken } from '../_shared/unsubscribeToken.ts';
import { eligibleForNewYearEmail } from './rules.ts';

const KIND = 'new_year_2027';
const Body = z.object({ dryRun: z.boolean().default(true) }).strict();
const json = (body: object, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...corsHeaders, 'Content-Type': 'application/json' },
});

// Reads all pages so a growing account list cannot silently truncate the audience.
// deno-lint-ignore no-explicit-any
async function allRows(query: () => any): Promise<any[]> {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query().range(from, from + 999);
    if (error) throw new Error('Unable to read announcement audience');
    rows.push(...(data ?? []));
    if (!data || data.length < 1000) return rows;
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const secret = Deno.env.get('CRON_SECRET') ?? '';
  if (secret.length < 32 || req.headers.get('x-cron-secret') !== secret) return json({ error: 'Unauthorized' }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: 'Invalid announcement request' }, 400);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const emailKey = Deno.env.get('RESEND_API_KEY');
  if (!url || !serviceKey || !emailKey) return json({ error: 'Email service unavailable' }, 503);
  try {
    const admin = createClient(url, serviceKey);
    const accounts = [];
    for (let page = 1; ; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) throw new Error('Unable to read accounts');
      accounts.push(...data.users);
      if (data.users.length < 1000) break;
    }
    const [left, deliveries, profiles] = await Promise.all([
      allRows(() => admin.from('email_unsubscribes').select('user_id').order('user_id')),
      allRows(() => admin.from('lifecycle_email_deliveries').select('user_id').eq('kind', KIND).order('user_id')),
      allRows(() => admin.from('profiles').select('user_id,display_name').order('user_id')),
    ]);
    const unsubscribed = new Set(left.map((r) => r.user_id));
    const claimed = new Set(deliveries.map((r) => r.user_id));
    const names = new Map(profiles.map((r) => [r.user_id, r.display_name as string | null]));
    const due = accounts.filter((u) => eligibleForNewYearEmail(!!u.email_confirmed_at, u.email, unsubscribed.has(u.id), claimed.has(u.id)));
    if (parsed.data.dryRun) return json({ dryRun: true, due: due.length, excluded: accounts.length - due.length });
    const resend = new Resend(emailKey);
    let sent = 0, failed = 0, skipped = 0;
    const errors: Record<string, number> = {};
    for (const account of due) {
      const { error: claimError } = await admin.from('lifecycle_email_deliveries').insert({ user_id: account.id, kind: KIND, status: 'sending' });
      if (claimError) {
        if (claimError.code === '23505') skipped++;
        else { failed++; errors.ledger_claim = (errors.ledger_claim ?? 0) + 1; }
        continue;
      }
      const release = () => admin.from('lifecycle_email_deliveries').delete().eq('user_id', account.id).eq('kind', KIND).eq('status', 'sending');
      const { data: preference, error: preferenceError } = await admin.from('email_unsubscribes').select('user_id').eq('user_id', account.id).maybeSingle();
      if (preference || preferenceError) { await release(); skipped++; continue; }
      try {
        const token = await unsubscribeToken(account.id, serviceKey);
        const firstName = names.get(account.id)?.trim().split(/\s+/)[0] || null;
        const html = messageEmailHtml({ ...NEW_YEAR_2027_EMAIL, firstName }, unsubscribePageUrl(account.id, token), 2027);
        const { error } = await resend.emails.send({
          from: Deno.env.get('WELCOME_EMAIL_FROM') || 'HidroAlly <hello@hidroally.com>',
          to: [account.email!], subject: NEW_YEAR_2027_EMAIL.subject, html,
          headers: {
            'List-Unsubscribe': `<${url}/functions/v1/email-unsubscribe?u=${account.id}&t=${token}>`,
            'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
          },
        }, { idempotencyKey: `announcement/${KIND}/${account.id}` });
        if (error) {
          await release(); failed++;
          errors[error.name] = (errors[error.name] ?? 0) + 1;
        } else {
          sent++;
          const { error: recordError } = await admin.from('lifecycle_email_deliveries').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('user_id', account.id).eq('kind', KIND);
          if (recordError) errors.ledger_update = (errors.ledger_update ?? 0) + 1;
        }
      } catch {
        // Keep uncertain sends claimed: a lost response must not cause a duplicate.
        failed++; errors.uncertain_delivery = (errors.uncertain_delivery ?? 0) + 1;
      }
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
    console.log(`[new-year-email] sent=${sent} failed=${failed} skipped=${skipped}`);
    return json({ dryRun: false, due: due.length, sent, failed, skipped, errors });
  } catch {
    return json({ error: 'Unable to prepare announcement audience' }, 500);
  }
});