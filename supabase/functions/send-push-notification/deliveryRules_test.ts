import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { REMINDER_LIMIT, CLIMATE_LIMIT, REMINDER_INTERVAL_MS, PUSH_TTL_SECONDS, pushExpiry, isExpiredPush, retiredWebSubscriptionIds, isQuietHour, hasCoordinates, climateCooldownBlocks } from './deliveryRules.ts';
Deno.test('check-ins allow at most one a day', () => assertEquals(REMINDER_LIMIT, 1));
Deno.test('climate allows at most six a day', () => assertEquals(CLIMATE_LIMIT, 6));
Deno.test('check-ins are at least 48 hours apart', () => assertEquals(REMINDER_INTERVAL_MS, 48 * 3600000));
Deno.test('an alert expires 45 minutes after it is sent', () => {
  assertEquals(PUSH_TTL_SECONDS, 2700);
  const sentAt = Date.UTC(2026, 11, 24, 14, 0);
  assertEquals(isExpiredPush(pushExpiry(sentAt), sentAt + 45 * 60000), false);
  assertEquals(isExpiredPush(pushExpiry(sentAt), sentAt + 45 * 60000 + 1), true);
  // A 2 PM heat alert reaching the device at 4 PM is dropped; one with no expiry (older sender) still shows.
  assertEquals(isExpiredPush(String(pushExpiry(sentAt)), sentAt + 2 * 3600000), true);
  assertEquals(isExpiredPush(undefined, sentAt + 2 * 3600000), false);
});
Deno.test('hidroally.space browsers are retired, hidroally.com and the phone app are kept', () => {
  const retired = retiredWebSubscriptionIds([
    { id: 'space', user_id: 'u1', origin: 'https://hidroally.space' },
    { id: 'com', user_id: 'u1', origin: 'https://www.hidroally.com' },
    { id: 'unknown', user_id: 'u1', origin: null },
    { id: 'phone', user_id: 'u1', device_token: 'abc', origin: null },
    { id: 'other-unknown', user_id: 'u2', origin: null },
    { id: 'guest', user_id: null, origin: null },
    { id: 'apex', user_id: 'u3', origin: 'https://hidroally.com' },
  ]);
  assertEquals([...retired].sort(), ['space', 'unknown']);
});
Deno.test('quiet hours are 10 PM until 6 AM', () => {
  assertEquals(isQuietHour(22), true); assertEquals(isQuietHour(5), true);
  assertEquals(isQuietHour(6), false); assertEquals(isQuietHour(21), false);
});
Deno.test('climate repeats wait exactly one hour', () => {
  for (const level of ['climate_moderate', 'climate_high', 'climate_extreme']) {
    assertEquals(climateCooldownBlocks(3599999, level, level), true);
    assertEquals(climateCooldownBlocks(3600000, level, level), false);
  }
});
Deno.test('climate cooldown permits severity escalation', () => {
  assertEquals(climateCooldownBlocks(1000, 'climate_moderate', 'climate_high'), false);
  assertEquals(climateCooldownBlocks(1000, 'climate_high', 'climate_extreme'), false);
});
Deno.test('zero longitude or latitude is a valid location', () => {
  assertEquals(hasCoordinates(0, 5), true); assertEquals(hasCoordinates(5, 0), true);
  assertEquals(hasCoordinates(null, 5), false); assertEquals(hasCoordinates(5, NaN), false);
});
import { climatePushOptions, climatePushCopy } from './deliveryRules.ts';
Deno.test('dry-heat High alert reads as plain English, without "humidity only"', () => {
  const [first, second] = climatePushOptions('high', 33.4, 32, 4);
  assertEquals(first.title, '⚠️ HidroAlly Alert: High Sweat Risk');
  assertEquals(first.body, 'Feels like 33.4°C, Humidity 32% (dry heat). Prepare cool-down strategies.');
  assertEquals(second, { title: 'Hot, dry air today 🌡️', body: 'Feels like 33°C, Humidity 32% (dry air). Drink cold water.' });
});
Deno.test('every level alternates established and new wording', () => {
  for (const [risk, uv] of [['moderate', 2], ['high', 3], ['high', 8], ['extreme', 5]] as const) {
    for (const humidity of [30, 80]) {
      const options = climatePushOptions(risk, 34, humidity, uv);
      assertEquals(options.length, 2);
      assertEquals(climatePushCopy(risk, 34, humidity, uv, 0), options[0]);
      assertEquals(climatePushCopy(risk, 34, humidity, uv, 1), options[1]);
      assertEquals(climatePushCopy(risk, 34, humidity, uv, 2), options[0]);
      for (const option of options) assertEquals(/humidity only|—/i.test(option.title + option.body), false);
    }
  }
});
Deno.test('dry air is never described as humid', () => {
  for (const risk of ['moderate', 'high', 'extreme']) for (const option of climatePushOptions(risk, 36, 30, 3))
    assertEquals(/sticky|humid flare|high humidity/i.test(option.title + option.body), false);
});
import { checkInPayload, checkInSkipReason, estimatedLocalHour, isRetiredCheckIn, isCheckInNotification } from './deliveryRules.ts';
const HOUR = 3600000;
const free = { localHour: 12, sentToday: 0, sinceReminderMs: null, sinceLogMs: null, episodeCount: 0 };
Deno.test('check-ins stay eligible with five through nine episodes but stop at ten or more', () => {
  for (const episodeCount of [0, 5, 9]) assertEquals(checkInSkipReason({ ...free, episodeCount }), null);
  for (const episodeCount of [10, 11, 70]) assertEquals(checkInSkipReason({ ...free, episodeCount }), 'establishedLogger');
});
Deno.test('check-in uses the repo wording with its emoji and buttons', () => {
  const payload = checkInPayload();
  assertEquals(payload.title, 'How are you feeling today?');
  assertEquals(payload.body, 'A quick check-in helps HidroAlly spot your triggers and warn you before tough days ✨');
  assertEquals(payload.tag, 'predictive-checkin');
  assertEquals(payload.url, '/log-episode');
  assertEquals(payload.actions.map(a => a.title), ['Quick check-in', 'See weather']);
});
Deno.test('check-in wordings take turns, starting with the repo wording, and all are recognised as check-ins', () => {
  const titles = [0, 1, 2, 3].map(step => checkInPayload(step).title);
  assertEquals(titles[0], 'How are you feeling today?');
  assertEquals(new Set(titles.slice(0, 3)).size, 3);
  assertEquals(titles[3], titles[0]);
  for (const step of [0, 1, 2]) {
    const payload = checkInPayload(step);
    assertEquals(isCheckInNotification(payload), true);
    assertEquals(isRetiredCheckIn(payload), false);
    assertEquals(payload.tag, 'predictive-checkin');
  }
});
Deno.test('check-in is silent from 10 PM until 6 AM', () => {
  assertEquals(checkInSkipReason({ ...free, localHour: 22 }), 'quietHours');
  assertEquals(checkInSkipReason({ ...free, localHour: 5 }), 'quietHours');
  assertEquals(checkInSkipReason({ ...free, localHour: 6 }), null);
  assertEquals(checkInSkipReason({ ...free, localHour: 21 }), null);
});
Deno.test('check-in stops after one in a day', () => {
  assertEquals(checkInSkipReason({ ...free, sentToday: 0 }), null);
  assertEquals(checkInSkipReason({ ...free, sentToday: 1 }), 'dailyLimit');
});
Deno.test('check-in waits 48 hours after the last check-in', () => {
  assertEquals(checkInSkipReason({ ...free, sinceReminderMs: 48 * HOUR - 1 }), 'recentReminder');
  assertEquals(checkInSkipReason({ ...free, sinceReminderMs: 48 * HOUR }), null);
});
Deno.test('check-in is skipped when the user logged in the last eight hours', () => {
  assertEquals(checkInSkipReason({ ...free, sinceLogMs: 8 * HOUR - 1 }), 'recentLog');
  assertEquals(checkInSkipReason({ ...free, sinceLogMs: 8 * HOUR }), null);
});
Deno.test('local hour follows longitude and falls back to UTC', () => {
  assertEquals(estimatedLocalHour(21, 4.86), 21);
  assertEquals(estimatedLocalHour(21, 15), 22);
  assertEquals(estimatedLocalHour(2, -75), 21);
  assertEquals(estimatedLocalHour(23, 30), 1);
  assertEquals(estimatedLocalHour(13, null), 13);
});
Deno.test('old eight-hour and missed check-ins stay retired, the new one does not', () => {
  assertEquals(isRetiredCheckIn(checkInPayload()), false);
  assertEquals(isCheckInNotification(checkInPayload()), true);
  for (const payload of [{ kind: 'missed-checkin' }, { tag: 'logging-reminder' },
    { title: '⏰ Time for Your Eight-Hour Check-In' }, { body: 'You missed your 8-hour check-in' }]) {
    assertEquals(isRetiredCheckIn(payload), true);
  }
  assertEquals(isRetiredCheckIn({ kind: 'high', title: '⚠️ HidroAlly: High Sweat Alert' }), false);
});
import { newYearGreetingPayload } from './deliveryRules.ts';
Deno.test('New Year 2027 notification uses community-focused wording without dashes and avoids check-in filters', () => {
  const personalized = newYearGreetingPayload('Ada Lovelace');
  assertEquals(personalized.title, 'Happy New Year, Ada! 🎉');
  assertEquals(personalized.tag, 'new-year-2027');
  assertEquals(personalized.kind, 'system');
  assertEquals(personalized.url, '/');
  assertEquals(/[—–]|\s-\s/.test(`${personalized.title} ${personalized.body}`), false);
  assertEquals(isCheckInNotification(personalized), false);
  assertEquals(isRetiredCheckIn(personalized), false);

  const fallback = newYearGreetingPayload(null);
  assertEquals(fallback.title, 'Happy New Year, Warrior! 🎉');
});
