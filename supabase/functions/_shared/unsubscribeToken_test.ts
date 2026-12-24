import { assertEquals, assertNotEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { unsubscribeToken, validUnsubscribeToken } from './unsubscribeToken.ts';

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';

Deno.test('a link signed for an account is accepted for that account', async () => {
  const token = await unsubscribeToken(A, 'secret');
  assertEquals(await validUnsubscribeToken(A, token, 'secret'), true);
});

Deno.test('a link cannot unsubscribe a different account', async () => {
  const token = await unsubscribeToken(A, 'secret');
  assertEquals(await validUnsubscribeToken(B, token, 'secret'), false);
  assertNotEquals(token, await unsubscribeToken(B, 'secret'));
});

Deno.test('a made-up or wrongly signed link is refused', async () => {
  assertEquals(await validUnsubscribeToken(A, 'x'.repeat(43), 'secret'), false);
  assertEquals(await validUnsubscribeToken(A, await unsubscribeToken(A, 'other'), 'secret'), false);
  assertEquals(await validUnsubscribeToken(A, await unsubscribeToken(A, 'secret'), ''), false);
});
