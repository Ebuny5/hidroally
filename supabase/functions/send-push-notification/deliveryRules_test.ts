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
