import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { eligibleForNewYearEmail } from './rules.ts';

Deno.test('New Year email includes confirmed accounts with an email', () => {
  assertEquals(eligibleForNewYearEmail(true, 'ada@example.com', false, false), true);
  assertEquals(eligibleForNewYearEmail(false, 'ada@example.com', false, false), false);
  assertEquals(eligibleForNewYearEmail(true, undefined, false, false), false);
});
Deno.test('New Year email respects unsubscribes', () => {
  assertEquals(eligibleForNewYearEmail(true, 'ada@example.com', true, false), false);
});
Deno.test('New Year email cannot repeat a claimed announcement', () => {
  assertEquals(eligibleForNewYearEmail(true, 'ada@example.com', false, true), false);
});