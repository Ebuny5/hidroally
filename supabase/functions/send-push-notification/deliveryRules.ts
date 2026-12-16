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
