import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { fcmFailure, testNotification } from './backgroundTestRules.ts';

Deno.test('project mismatch is distinct from permission denial', () => {
  assertEquals(fcmFailure(403, { error: { details: [{ errorCode: 'SENDER_ID_MISMATCH' }] } }).error, 'firebase_project_mismatch');
  assertEquals(fcmFailure(403, { error: { status: 'PERMISSION_DENIED' } }).error, 'fcm_permission_or_api_denied');
});
Deno.test('only an explicit unregistered code marks a token expired', () => {
  assertEquals(fcmFailure(404, {}).error, 'fcm_endpoint_or_token_not_found');
  assertEquals(fcmFailure(404, { error: { details: [{ errorCode: 'UNREGISTERED' }] } }).error, 'subscription_expired');
  assertEquals(fcmFailure(400, {}).error, 'fcm_invalid_payload');
});
Deno.test('diagnostic result drops private text and arbitrary fields', () => {
  const result = fcmFailure(401, { error: { message: 'private-key-and-device-token', status: 'UNAUTHENTICATED', details: [{ errorCode: 'secret', token: 'private-token' }] } });
  assertEquals(result, { success: false, error: 'fcm_auth_failed', httpStatus: 401, details: { status: 'UNAUTHENTICATED', code: '' } });
});
Deno.test('test is independent of climate and check-in and never claims receipt', () => {
  const notification = testNotification('test-id');
  assertEquals(notification.kind, 'background-test');
  assertEquals(notification.title, 'HidroAlly Background Test');
  assertEquals(notification.body.includes('confirm'), true);
});