// Decides which automated email, if any, a person is due today. No sending happens here.

export const SPOTLIGHTS = ['spotlight_radar', 'spotlight_analytics', 'spotlight_care_guide', 'spotlight_band'] as const;
export type EmailKind = 'first_log_nudge' | 'meet_chat' | 'report_milestone' | typeof SPOTLIGHTS[number];
export const EMAIL_KINDS: EmailKind[] = ['first_log_nudge', 'meet_chat', 'report_milestone', ...SPOTLIGHTS];

/** The owner's timing: a nudge after three quiet days, the chat introduction after a week. */
export const NUDGE_AFTER_DAYS = 3;
export const CHAT_AFTER_DAYS = 7;
/** Never more than one automated email a week to the same person. */
export const EMAIL_GAP_DAYS = 7;
/** Feature spotlights start after three weeks and come at most every two weeks. */
export const SPOTLIGHT_AFTER_DAYS = 21;
export const SPOTLIGHT_GAP_DAYS = 14;
/** Same unlock rule as the app's report and badge (src/utils/warriorEligibility.ts). */
export const REQUIRED_EPISODES = 10;
export const REQUIRED_WEEKS = 2;

/** Launch timestamp kept for optional cutoff testing; all accounts are included by default. */
export const LIFECYCLE_LAUNCH = '2026-12-24T16:48:00Z';
/** Include every confirmed account (existing and new), evaluated strictly by logging history. */
export const INCLUDE_EARLIER_ACCOUNTS = true;

export interface Person {
  createdAt: string;
  emailConfirmed: boolean;
  unsubscribed: boolean;
  /** Every saved log, dry days included. */
  episodes: { date: string; isDryDay: boolean }[];
  /** Automated emails already sent or being sent. */
  sent: { kind: string; at: string }[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const daysBetween = (from: string, now: Date) => (now.getTime() - new Date(from).getTime()) / DAY_MS;

/** Monday that starts the week of a date, as a day number, so two dates share it only in one week. */
const weekOf = (iso: string) => {
  const day = Math.floor(new Date(iso).getTime() / DAY_MS);
  return day - ((day + 3) % 7);
};

export function reportUnlocked(episodes: Person['episodes']): boolean {
  const flareUps = episodes.filter((e) => !e.isDryDay && !isNaN(new Date(e.date).getTime()));
  return flareUps.length >= REQUIRED_EPISODES && new Set(flareUps.map((e) => weekOf(e.date))).size >= REQUIRED_WEEKS;
}

export function nextEmail(person: Person, now: Date, includeEarlierAccounts = INCLUDE_EARLIER_ACCOUNTS): EmailKind | null {
  if (!person.emailConfirmed || person.unsubscribed) return null;
  if (!includeEarlierAccounts && new Date(person.createdAt) < new Date(LIFECYCLE_LAUNCH)) return null;

  const age = daysBetween(person.createdAt, now);
  if (!(age >= NUDGE_AFTER_DAYS)) return null;

  const had = (kind: EmailKind) => person.sent.some((s) => s.kind === kind);
  const sinceLast = person.sent.length ? Math.min(...person.sent.map((s) => daysBetween(s.at, now))) : Infinity;
  if (sinceLast < EMAIL_GAP_DAYS) return null;

  if (!had('report_milestone') && reportUnlocked(person.episodes)) return 'report_milestone';

  // Someone who logged in the last day is already active; a reminder would only be noise.
  if (person.episodes.some((e) => Math.abs(daysBetween(e.date, now)) < 1)) return null;

  if (person.episodes.length === 0 && !had('first_log_nudge')) return 'first_log_nudge';
  if (age >= CHAT_AFTER_DAYS && !had('meet_chat')) return 'meet_chat';

  if (age >= SPOTLIGHT_AFTER_DAYS && sinceLast >= SPOTLIGHT_GAP_DAYS) {
    const hasFlareUps = person.episodes.some((e) => !e.isDryDay);
    // Analytics and the Care Guide are built from a person's own flare-ups, so they wait for one.
    const needsLogs = (kind: EmailKind) => kind === 'spotlight_analytics' || kind === 'spotlight_care_guide';
    return SPOTLIGHTS.find((kind) => !had(kind) && (hasFlareUps || !needsLogs(kind))) ?? null;
  }
  return null;
}
