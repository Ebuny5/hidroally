import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { handleBackgroundTests } from './backgroundTests.ts';

const id = '11111111-1111-4111-8111-111111111111';
const failSend = () => { throw new Error('Must not send during scheduling'); };
Deno.test('scheduling uses authenticated identity and never a client timer or immediate send', async () => {
  let args: unknown;
  const db = { rpc: (_: string, a: unknown) => { args = a; return { data: { id, status: 'pending' } }; } };
  const response = await handleBackgroundTests({ action: 'schedule_background_test', subscriptionId: id, userId: 'forged' }, db, 'verified-owner', 'configured', failSend);
  assertEquals(response.status, 200);
  assertEquals(args, { p_subscription_id: id, p_user_id: 'verified-owner' });
});
Deno.test('unsigned users cannot schedule or confirm', async () => {
  const response = await handleBackgroundTests({ action: 'schedule_background_test', subscriptionId: id }, {}, null, 'configured', failSend);
  assertEquals(response.status, 401);
});
Deno.test('native test processes once and bypasses climate eligibility', async () => {
  let claimed = false;
  let sends = 0;
  let stored: any;
  const db = {
    rpc: () => { const data = claimed ? [] : [{ id, subscription_id: id, user_id: 'owner' }]; claimed = true; return { data }; },
    from: (table: string) => {
      if (table === 'push_subscriptions') return { select: () => ({ eq: () => ({ maybeSingle: () => ({ data: { device_token: 'test-token', platform: 'android', user_id: 'owner', is_active: true } }) }) }) };
      return { update: (value: unknown) => { stored = value; return { eq: () => ({ eq: () => ({}) }) }; } };
    },
  };
  const send = async () => { sends++; return { success: true, httpStatus: 200, messageId: 'projects/test/messages/1' }; };
  await handleBackgroundTests({ action: 'process_background_tests' }, db, null, 'configured', send);
  await handleBackgroundTests({ action: 'process_background_tests' }, db, null, 'configured', send);
  assertEquals(sends, 1);
  assertEquals(stored.status, 'accepted');
  assertEquals(stored.received, undefined);
});
Deno.test('confirmation belongs to the verified user and does not edit FCM acceptance', async () => {
  let args: unknown;
  const db = { rpc: (_: string, a: unknown) => { args = a; return {}; } };
  await handleBackgroundTests({ action: 'confirm_background_test', testId: id, received: false }, db, 'verified-owner', 'configured', failSend);
  assertEquals(args, { p_test_id: id, p_received: false, p_user_id: 'verified-owner' });
});