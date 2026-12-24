// Sends the automated emails (first log nudge, chat introduction, report milestone, feature
// spotlights). Called once a day by the database schedule; nothing in the app calls it.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { Resend } from 'npm:resend';
import { z } from 'npm:zod@3';
import { messageEmailHtml } from '../_shared/emailLayout.ts';
import { unsubscribePageUrl, unsubscribeToken } from '../_shared/unsubscribeToken.ts';
import { LIFECYCLE_EMAILS } from './emails.ts';
import { EMAIL_KINDS, type EmailKind, nextEmail, type Person } from './rules.ts';

const FROM_EMAIL = Deno.env.get('WELCOME_EMAIL_FROM') || 'HidroAlly <hello@hidroally.com>';
const MIN_CRON_SECRET_LENGTH = 32;
/** A safety cap, and a pause between sends that stays inside the mail provider's rate limit. */
const MAX_PER_RUN = 60;
const SEND_PAUSE_MS = 600;
const PAGE = 1000;

const BodySchema = z.object({ dryRun: z.boolean().optional() });

interface Due { userId: string; email: string; firstName: string | null; kind: EmailKind }

const json = (body: object, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

function authorised(req: Request, serviceKey: string): boolean {
  const cronSecret = Deno.env.get('CRON_SECRET') ?? '';
  if (cronSecret.length >= MIN_CRON_SECRET_LENGTH && req.headers.get('x-cron-secret') === cronSecret) return true;
  return !!serviceKey && req.headers.get('authorization') === `Bearer ${serviceKey}`;
}

// deno-lint-ignore no-explicit-any
async function allRows(query: () => any): Promise<any[]> {
  const rows = [];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await query().range(from, from + PAGE - 1);
    if (error) throw new Error(`read failed: ${error.message}`);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE) return rows;
  }
}

// deno-lint-ignore no-explicit-any
async function findDue(admin: any, now: Date): Promise<Due[]> {
  const accounts = [];
  for (let page = 1; ; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: PAGE });
    if (error) throw new Error(`accounts read failed: ${error.message}`);
    accounts.push(...data.users);
    if (data.users.length < PAGE) break;
  }
  const [unsubscribes, sent, episodes, profiles] = await Promise.all([
    allRows(() => admin.from('email_unsubscribes').select('user_id').order('user_id')),
    allRows(() => admin.from('lifecycle_email_deliveries').select('user_id, kind, created_at').order('user_id').order('kind')),
    allRows(() => admin.from('episodes').select('user_id, date, is_dry_day').order('id')),
    allRows(() => admin.from('profiles').select('user_id, display_name').order('id')),
  ]);
  const unsubscribed = new Set(unsubscribes.map((r) => r.user_id));
  const group = <T>(rows: { user_id: string }[], pick: (r: any) => T) => {
    const map = new Map<string, T[]>();
    for (const r of rows) map.set(r.user_id, [...(map.get(r.user_id) ?? []), pick(r)]);
    return map;
  };
  const sentBy = group(sent, (r) => ({ kind: r.kind as string, at: r.created_at as string }));
  const episodesBy = group(episodes, (r) => ({ date: r.date as string, isDryDay: !!r.is_dry_day }));
  const names = new Map(profiles.map((p) => [p.user_id, p.display_name as string | null]));

  const due: Due[] = [];
  for (const account of accounts) {
    if (!account.email) continue;
    const person: Person = {
      createdAt: account.created_at,
      emailConfirmed: !!account.email_confirmed_at,
      unsubscribed: unsubscribed.has(account.id),
      episodes: episodesBy.get(account.id) ?? [],
      sent: sentBy.get(account.id) ?? [],
    };
    const kind = nextEmail(person, now);
    if (kind) due.push({ userId: account.id, email: account.email, firstName: names.get(account.id)?.trim().split(/\s+/)[0] || null, kind });
  }
  return due;
}

// deno-lint-ignore no-explicit-any
async function sendAll(admin: any, due: Due[], serviceKey: string, functionsUrl: string) {
  const resend = new Resend(Deno.env.get('RESEND_API_KEY'));
  const year = new Date().getUTCFullYear();
  let sent = 0, failed = 0, skipped = 0;
  for (const item of due.slice(0, MAX_PER_RUN)) {
    // The record is written first: a second run, or a retry, cannot send the same email again.
    const { error: claimError } = await admin.from('lifecycle_email_deliveries').insert({ user_id: item.userId, kind: item.kind, status: 'sending' });
    if (claimError) { skipped++; continue; }
    // The person may have unsubscribed since the list was built.
    const { data: left, error: preferenceError } = await admin.from('email_unsubscribes').select('user_id').eq('user_id', item.userId).maybeSingle();
    const release = () => admin.from('lifecycle_email_deliveries').delete().eq('user_id', item.userId).eq('kind', item.kind).eq('status', 'sending');
    if (left || preferenceError) { await release(); skipped++; continue; }
    try {
      const content = LIFECYCLE_EMAILS[item.kind];
      const token = await unsubscribeToken(item.userId, serviceKey);
      const html = messageEmailHtml({ ...content, firstName: item.firstName }, unsubscribePageUrl(item.userId, token), year);
      const headers = { 'List-Unsubscribe': `<${functionsUrl}/email-unsubscribe?u=${item.userId}&t=${token}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' };
      const { error } = await resend.emails.send(
        { from: FROM_EMAIL, to: [item.email], subject: content.subject, html, headers },
        { idempotencyKey: `lifecycle/${item.kind}/${item.userId}` },
      );
      if (error) { await release(); failed++; }
      else {
        await admin.from('lifecycle_email_deliveries').update({ status: 'sent', sent_at: new Date().toISOString() }).eq('user_id', item.userId).eq('kind', item.kind);
        sent++;
      }
    } catch {
      // Unclear whether the provider accepted it: keep the record rather than risk a duplicate.
      failed++;
    }
    await new Promise((resolve) => setTimeout(resolve, SEND_PAUSE_MS));
  }
  console.log(`[lifecycle-emails] sent=${sent} failed=${failed} skipped=${skipped} due=${due.length}`);
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const serviceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  if (!authorised(req, serviceKey)) return json({ error: 'Unauthorized' }, 401);
  const parsed = BodySchema.safeParse(await req.json().catch(() => ({})));
  if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
  if (!url || !serviceKey || !Deno.env.get('RESEND_API_KEY')) return json({ error: 'Email service is unavailable' }, 503);

  try {
    const admin = createClient(url, serviceKey);
    const due = await findDue(admin, new Date());
    const counts = Object.fromEntries(EMAIL_KINDS.map((kind) => [kind, due.filter((d) => d.kind === kind).length]));
    console.log(`[lifecycle-emails] ${parsed.data.dryRun ? 'practice run' : 'run'} due=${due.length} ${JSON.stringify(counts)}`);
    // A practice run reports how many of each email are due, never who, and sends nothing.
    if (parsed.data.dryRun) return json({ dryRun: true, due: due.length, counts });
    // Answer the scheduler straight away; sending carries on in the background.
    // deno-lint-ignore no-explicit-any
    (globalThis as any).EdgeRuntime?.waitUntil(sendAll(admin, due, serviceKey, `${url}/functions/v1`));
    return json({ accepted: true, due: due.length }, 202);
  } catch (error) {
    console.error('[lifecycle-emails] failed', error instanceof Error ? error.message : error);
    return json({ error: 'Unable to prepare the emails' }, 500);
  }
});
