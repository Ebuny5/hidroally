import { z } from 'https://esm.sh/zod@3.23.8';
import { testNotification, type PushResult } from './backgroundTestRules.ts';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('background_test_status'), deviceToken: z.string().min(1).max(4096).optional() }),
  z.object({ action: z.literal('schedule_background_test'), subscriptionId: z.string().uuid(), deviceToken: z.string().min(1).max(4096).optional() }),
  z.object({ action: z.literal('confirm_background_test'), testId: z.string().uuid(), received: z.boolean() }),
  z.object({ action: z.literal('process_background_tests') }),
]);
export async function handleBackgroundTests(body: unknown, db: any, callerId: string | null, configuration: string, send: (token: string, payload: any, platform: string) => Promise<PushResult>, corsHeaders: Record<string, string> = {}) {
  const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  const parsed = schema.safeParse(body);
  if (!parsed.success) return reply({ error: 'Invalid test request' }, 400);
  const input = parsed.data;
  if (input.action === 'process_background_tests') {
    // Caller was authenticated as the cron service by the existing entrypoint.
    const { data: jobs, error } = await db.rpc('claim_background_push_tests');
    if (error) return reply({ error: 'scheduled_job_claim_failed' }, 500);
    let accepted = 0;
    for (const job of jobs || []) {
      const { data: sub, error: subError } = await db.from('push_subscriptions').select('device_token,platform,user_id,is_active').eq('id', job.subscription_id).maybeSingle();
      let result: PushResult;
      if (subError) result = { success: false, error: 'registration_lookup_failed' };
      else if (!sub || !sub.is_active || sub.user_id !== job.user_id || sub.platform !== 'android' || !sub.device_token) result = { success: false, error: 'android_registration_missing' };
      else result = await send(sub.device_token, testNotification(job.id), 'android');
      const { error: writeError } = await db.from('background_push_tests').update({ status: result.success ? 'accepted' : 'failed', completed_at: new Date().toISOString(), http_status: result.httpStatus ?? null, fcm_message_id: result.messageId ?? null, error_category: result.error ?? null, error_details: result.details ?? null }).eq('id', job.id).eq('status', 'processing');
      if (writeError) console.error('Background test result persistence failed');
      if (result.success) accepted++;
    }
    return reply({ processed: jobs?.length || 0, accepted });
  }
  if (!callerId) return reply({ error: 'Sign in to test your Android notifications.' }, 401);
  if (input.action === 'confirm_background_test') {
    const { error } = await db.rpc('confirm_background_push_test', { p_test_id: input.testId, p_received: input.received, p_user_id: callerId });
    return error ? reply({ error: 'Accepted test not found for this account.' }, 400) : reply({ success: true });
  }
  if (input.action === 'schedule_background_test') {
    if (input.deviceToken) {
      const { data, error } = await db.from('push_subscriptions').select('id').eq('id', input.subscriptionId).eq('user_id', callerId).eq('device_token', input.deviceToken).maybeSingle();
      if (error || !data) return reply({ error: 'This installation is not registered to your account.' }, 400);
    }
    const { data, error } = await db.rpc('schedule_background_push_test', { p_subscription_id: input.subscriptionId, p_user_id: callerId });
    return error ? reply({ error: 'Unable to schedule. Check your active Android registration and scheduled sender.' }, 400) : reply({ test: data });
  }
  let query = db.from('push_subscriptions').select('id,app_version,latitude,longitude,last_seen_at,updated_at').eq('user_id', callerId).eq('platform', 'android').eq('kind', 'android').eq('is_active', true).not('device_token', 'is', null).order('updated_at', { ascending: false });
  if (input.deviceToken) query = query.eq('device_token', input.deviceToken);
  const { data: devices, error: deviceError } = await query;
  const { data: tests, error: testError } = await db.from('background_push_tests').select('*').eq('user_id', callerId).order('created_at', { ascending: false }).limit(1);
  if (deviceError || testError) return reply({ error: 'Unable to read Android registration or test results.' }, 500);
  return reply({ configuration, devices: (devices || []).map((d: any) => ({ id: d.id, appVersion: d.app_version, locationAvailable: d.latitude != null && d.longitude != null, updatedAt: d.updated_at })), test: tests?.[0] ?? null });
}