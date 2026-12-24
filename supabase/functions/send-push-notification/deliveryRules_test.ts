import { assertEquals } from 'https://deno.land/std@0.224.0/assert/mod.ts';
import { REMINDER_LIMIT, CLIMATE_LIMIT, REMINDER_INTERVAL_MS, isQuietHour, hasCoordinates, climateCooldownBlocks } from './deliveryRules.ts';
Deno.test('check-ins allow at most two a day', () => assertEquals(REMINDER_LIMIT, 2));
Deno.test('climate allows at most six a day', () => assertEquals(CLIMATE_LIMIT, 6));
Deno.test('check-in interval is eight hours', () => assertEquals(REMINDER_INTERVAL_MS, 28800000));
Deno.test('quiet hours are 10 PM until 6 AM', () => {
  assertEquals(isQuietHour(22), true); assertEquals(isQuietHour(5), true);
  assertEquals(isQuietHour(6), false); assertEquals(isQuietHour(21), false);
});
Deno.test('two-hour climate cooldown permits severity escalation', () => {
  assertEquals(climateCooldownBlocks(7199999, 'climate_high', 'climate_high'), true);
  assertEquals(climateCooldownBlocks(7200000, 'climate_high', 'climate_high'), false);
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
  assertEquals(first.body, 'High Sweat Alert: RealFeel 33.4°C, caused mainly by heat. Humidity is 32%. Prepare cool-down strategies.');
  assertEquals(second, { title: 'Hot, dry air today 🌡️', body: 'Feels like 33°C and dry. Reschedule outdoor activities and drink cold water.' });
});
Deno.test('every level alternates established and new wording', () => {
  for (const [risk, uv] of [['moderate', 2], ['high', 3], ['high', 8], ['extreme', 5]] as const) {
    for (const humidity of [30, 80]) {
      const options = climatePushOptions(risk, 34, humidity, uv);
      assertEquals(options.length, 2);
      assertEquals(climatePushCopy(risk, 34, humidity, uv, 0), options[0]);
      assertEquals(climatePushCopy(risk, 34, humidity, uv, 1), options[1]);
      assertEquals(climatePushCopy(risk, 34, humidity, uv, 2), options[0]);
      for (const option of options) assertEquals(/humidity only/i.test(option.body), false);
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
Deno.test('check-in is silent from 10 PM until 6 AM', () => {
  assertEquals(checkInSkipReason({ ...free, localHour: 22 }), 'quietHours');
  assertEquals(checkInSkipReason({ ...free, localHour: 5 }), 'quietHours');
  assertEquals(checkInSkipReason({ ...free, localHour: 6 }), null);
  assertEquals(checkInSkipReason({ ...free, localHour: 21 }), null);
});
Deno.test('check-in stops after two in a day', () => {
  assertEquals(checkInSkipReason({ ...free, sentToday: 1 }), null);
  assertEquals(checkInSkipReason({ ...free, sentToday: 2 }), 'dailyLimit');
});
Deno.test('check-in waits eight hours after the last check-in', () => {
  assertEquals(checkInSkipReason({ ...free, sinceReminderMs: 8 * HOUR - 1 }), 'recentReminder');
  assertEquals(checkInSkipReason({ ...free, sinceReminderMs: 8 * HOUR }), null);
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
