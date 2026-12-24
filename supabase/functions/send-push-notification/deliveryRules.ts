export const REMINDER_LIMIT = 1;
export const CHECK_IN_EPISODE_CUTOFF = 10;
export const CLIMATE_LIMIT = 6;
/** A newcomer gets a check-in at most once every 48 hours. */
export const REMINDER_INTERVAL_MS = 48 * 60 * 60 * 1000;
/** No check-in within eight hours of the person's last log. */
export const RECENT_LOG_MS = 8 * 60 * 60 * 1000;
/** An alert describes the weather now: one not delivered within 45 minutes is dropped, never shown late. */
export const PUSH_TTL_SECONDS = 45 * 60;
export const pushExpiry = (sentAtMs: number) => sentAtMs + PUSH_TTL_SECONDS * 1000;
export const isExpiredPush = (expiresAt: unknown, nowMs: number) => {
  const at = Number(expiresAt);
  return Number.isFinite(at) && at > 0 && nowMs > at;
};
/** Browser alerts belong to hidroally.com; registrations made on the old hidroally.space address are retired. */
const OFFICIAL_HOSTS = ['hidroally.com', 'www.hidroally.com'];
const hostOf = (origin: unknown) => { try { return new URL(String(origin || '')).hostname.toLowerCase(); } catch { return ''; } };
export const isOfficialOrigin = (origin: unknown) => OFFICIAL_HOSTS.includes(hostOf(origin));
/**
 * Browser registrations to switch off: any made on hidroally.space, and any with no recorded
 * address once the same account has a browser confirmed on hidroally.com. Phone-app
 * registrations and browsers of people without an account are never touched.
 */
export function retiredWebSubscriptionIds(
  subs: { id: string; user_id?: string | null; device_token?: string | null; origin?: string | null }[],
): Set<string> {
  const web = subs.filter(sub => !sub.device_token);
  const confirmed = new Set(web.filter(sub => sub.user_id && isOfficialOrigin(sub.origin)).map(sub => sub.user_id));
  return new Set(web.filter(sub => {
    const host = hostOf(sub.origin);
    if (host === 'hidroally.space' || host.endsWith('.hidroally.space')) return true;
    return !sub.origin && !!sub.user_id && confirmed.has(sub.user_id);
  }).map(sub => sub.id));
}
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
/** The smart check-in, worded exactly as the owner's newgooglehidro repo writes it. */
export const CHECK_IN_TITLE = 'How are you feeling today?';
export const CHECK_IN_BODY = 'A quick check-in helps HidroAlly spot your triggers and warn you before tough days ✨';
/** The owner's wording first, then gentle alternatives; they take turns with each check-in a person has had. */
export const CHECK_IN_WORDINGS: { title: string; body: string }[] = [
  { title: CHECK_IN_TITLE, body: CHECK_IN_BODY },
  { title: 'How has today been for you? 🌿', body: 'Whether it was a calm day or a sweaty one, a quick note helps HidroAlly learn what sets you off.' },
  { title: 'A moment for you, Warrior 💙.', body: 'Log how your skin has been lately. Every entry helps HidroAlly warn you earlier before tough days.' },
];
export function checkInPayload(step = 0) {
  const { title, body } = CHECK_IN_WORDINGS[(Number.isFinite(step) ? Math.max(0, Math.floor(step)) : 0) % CHECK_IN_WORDINGS.length];
  return {
    title, body, tag: 'predictive-checkin', type: 'reminder', kind: 'reminder',
    url: '/log-episode',
    actions: [
      { action: 'log', title: 'Quick check-in', url: '/log-episode' },
      { action: 'climate', title: 'See weather', url: '/climate' },
    ],
  };
}
/** Local hour estimated from longitude (15 degrees an hour); UTC when the device has no saved location. */
export function estimatedLocalHour(utcHour: number, longitude: unknown): number {
  const offset = typeof longitude === 'number' && Number.isFinite(longitude) ? Math.round(longitude / 15) : 0;
  return (((utcHour + offset) % 24) + 24) % 24;
}
export type CheckInSkip = 'establishedLogger' | 'quietHours' | 'dailyLimit' | 'recentReminder' | 'recentLog';
/** The repo's check-in conditions, in its order. Null means the check-in may be sent. */
export function checkInSkipReason(state: {
  localHour: number; sentToday: number; sinceReminderMs: number | null; sinceLogMs: number | null; episodeCount: number;
}): CheckInSkip | null {
  if (state.episodeCount >= CHECK_IN_EPISODE_CUTOFF) return 'establishedLogger';
  if (isQuietHour(state.localHour)) return 'quietHours';
  if (state.sentToday >= REMINDER_LIMIT) return 'dailyLimit';
  if (state.sinceReminderMs !== null && state.sinceReminderMs < REMINDER_INTERVAL_MS) return 'recentReminder';
  if (state.sinceLogMs !== null && state.sinceLogMs < RECENT_LOG_MS) return 'recentLog';
  return null;
}
/** The old eight-hour and missed check-in alerts stay retired, whoever queues one. */
export function isRetiredCheckIn(payload: {
  type?: unknown; kind?: unknown; tag?: unknown; title?: unknown; body?: unknown;
} = {}): boolean {
  return [payload.type, payload.kind].some(value => String(value) === 'missed-checkin')
    || /logging-reminder/i.test(String(payload.tag || ''))
    || /missed|eight.hour|8.hour|time\s+to\s+log/i.test(`${payload.title || ''} ${payload.body || ''}`);
}
/** Any check-in, old or new: only the server's own schedule may send one, and none plays a voice. */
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
