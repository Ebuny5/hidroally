export const REMINDER_LIMIT = 2;
export const CLIMATE_LIMIT = 6;
export const REMINDER_INTERVAL_MS = 8 * 60 * 60 * 1000;
export const CLIMATE_COOLDOWN_MS = 2 * 60 * 60 * 1000;
export const isQuietHour = (hour: number) => hour >= 22 || hour < 6;
export const hasCoordinates = (latitude: unknown, longitude: unknown) => typeof latitude === 'number' && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90 && typeof longitude === 'number' && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
export function climateCooldownBlocks(elapsed: number, previous: string, next: string): boolean {
  const ranks: Record<string, number> = { climate_moderate: 1, climate_high: 2, climate_extreme: 3 };
  return elapsed < CLIMATE_COOLDOWN_MS && (ranks[next] || 0) <= (ranks[previous] || 0);
}
/**
 * Closed-app climate alert wording. Each level keeps its established wording as the
 * first option and the plain-language wording as the second; step (alerts already sent
 * today) alternates them. Wording only: levels, limits and timing are decided elsewhere.
 */
export function climatePushOptions(
  risk: string, realFeel: number, humidity: number, uv: number,
): { title: string; body: string }[] {
  const exact = `${realFeel.toFixed(1)}°C`;
  const feel = `${Math.round(realFeel)}°C`;
  const hum = `${Math.round(humidity)}%`;
  const humid = humidity >= 65;
  if (risk === 'extreme') return [
    { title: '🚨 HidroAlly: Extreme Flare Hazard', body: `Extreme Flare Hazard: Severe heat load (RealFeel ${exact}). Move to a cool or shaded place.` },
    { title: humid ? 'Very hot & sticky right now 🥵' : 'Intense heat right now ☀️', body: humid
      ? `Feels like ${feel} with ${hum} humidity, so sweat dries slowly. Stick to a cool place and drink plenty of water.`
      : `Feels like ${feel} and dry. Reschedule outdoor activities and drink cold water.` },
  ];
  if (risk === 'high' && uv >= 7) return [
    { title: `☀️ Scorching Sun Alert (UV ${uv.toFixed(1)})`, body: 'Scorching Sun Alert: Strong direct sunlight can bring on sudden face and palm sweating. Seek shade and use a cooling compress.' },
    { title: `Strong sun right now (UV ${uv.toFixed(1)}) ☀️`, body: 'Direct sun can trigger face and palm flares quickly. Seek shade and keep a cool cloth handy.' },
  ];
  if (risk === 'high') return [
    { title: '⚠️ HidroAlly: High Sweat Alert', body: humid
      ? `High Sweat Alert: RealFeel ${exact} with high humidity (${hum}). Prepare cool-down strategies.`
      : `High Sweat Alert: RealFeel ${exact}, caused mainly by heat. Humidity is ${hum}. Prepare cool-down strategies.` },
    humid
      ? { title: 'Warm & humid flare risk 💧', body: `Feels like ${feel} with ${hum} humidity. Stay near a fan or AC and take cool sips.` }
      : { title: 'Hot, dry air today 🌡️', body: `Feels like ${feel} and dry. Reschedule outdoor activities and drink cold water.` },
  ];
  return [
    { title: '⚠️ HidroAlly: Moderate Sweat Risk', body: `Moderate Sweat Risk: RealFeel reached ${exact}. Monitor symptoms and stay hydrated.` },
    { title: 'Warm weather heads-up 🌤️', body: humid
      ? `Feels like ${feel} with ${hum} humidity. Light layers and airflow help keep skin comfortable.`
      : `Feels like ${feel} right now. Sipping cool water can help keep flares calm.` },
  ];
}
export function climatePushCopy(risk: string, realFeel: number, humidity: number, uv: number, step = 0): { title: string; body: string } {
  const options = climatePushOptions(risk, realFeel, humidity, uv);
  return options[(Number.isFinite(step) ? Math.max(0, Math.floor(step)) : 0) % options.length];
}
/** Check-in delivery stays disabled until the owner requests a replacement. */
export function isCheckInNotification(payload: {
  channel?: unknown; channelId?: unknown; type?: unknown; kind?: unknown;
  tag?: unknown; title?: unknown; body?: unknown;
} = {}): boolean {
  return [payload.channel, payload.channelId, payload.type, payload.kind]
    .some(value => ['reminder', 'checkin', 'missed-checkin', 'check-in-reminders'].includes(String(value)))
    || /logging-reminder/i.test(String(payload.tag || ''))
    || /check[‑-]?in|eight.hour|8.hour|time\s+to\s+log/i.test(`${payload.title || ''} ${payload.body || ''}`);
}
/** Android channel and res/raw sound for a push: each climate risk level speaks its own recording. */
export function climateVoiceDelivery(kind: string, isClimate: boolean): { channelId: string; sound: string } {
  if (!isClimate) return { channelId: 'reminder', sound: 'default' };
  const severity = ['extreme', 'high', 'moderate', 'low'].find(level => new RegExp(level, 'i').test(kind));
  return severity
    ? { channelId: `climate_voice_${severity}`, sound: `climate_${severity}` }
    : { channelId: 'climate', sound: 'default' };
}
