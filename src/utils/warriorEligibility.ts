import { startOfWeek, format } from "date-fns";

export interface WarriorEligibilityResult {
  unlocked: boolean;
  totalEpisodes: number;
  distinctWeeks: number;
  episodesNeeded: number;
  weeksNeeded: number;
  message: string;
}

/** The owner's rule: the doctor's report and the Warrior badge open after this many flare-ups… */
export const REQUIRED_EPISODES = 10;
/** …logged in at least this many different calendar weeks. */
export const REQUIRED_WEEKS = 2;

const RULE = `at least ${REQUIRED_EPISODES} flare-up episodes across ${REQUIRED_WEEKS} different weeks`;
const plural = (n: number, word: string) => `${n} more ${word}${n === 1 ? "" : "s"}`;

const episodeDate = (ep: any): Date | null => {
  const value = ep?.date || ep?.datetime || ep?.created_at;
  if (!value) return null;
  const d = new Date(value);
  return isNaN(d.getTime()) ? null : d;
};
const dayKey = (d: Date) => format(d, "yyyy-MM-dd");

/**
 * Whether the person may download the doctor's report and share the Warrior badge.
 * Dry days never count: only flare-up episodes, in at least two different calendar weeks.
 */
export function checkWarriorEligibility(episodes: any[]): WarriorEligibilityResult {
  const flareUps = (Array.isArray(episodes) ? episodes : []).filter(ep => !ep?.is_dry_day && episodeDate(ep));
  const totalEpisodes = flareUps.length;
  const distinctWeeks = new Set(
    flareUps.map(ep => dayKey(startOfWeek(episodeDate(ep)!, { weekStartsOn: 1 })))
  ).size;

  const unlocked = totalEpisodes >= REQUIRED_EPISODES && distinctWeeks >= REQUIRED_WEEKS;
  const episodesNeeded = Math.max(0, REQUIRED_EPISODES - totalEpisodes);
  const weeksNeeded = Math.max(0, REQUIRED_WEEKS - distinctWeeks);

  let message: string;
  if (unlocked) {
    message = "Warrior Status active: You have unlocked clinical reports and badge status!";
  } else if (totalEpisodes === 0) {
    message = `You have logged 0 episodes. To unlock clinical reports and the Hyperhidrosis Warrior Badge, you must log ${RULE}.`;
  } else if (episodesNeeded > 0 && weeksNeeded > 0) {
    message = `Clinical report locked: Log ${plural(episodesNeeded, "flare-up episode")} across ${plural(weeksNeeded, "week")} (${RULE} required).`;
  } else if (episodesNeeded > 0) {
    message = `Clinical report locked: Log ${plural(episodesNeeded, "flare-up episode")} to meet the ${REQUIRED_EPISODES}-episode minimum.`;
  } else {
    message = `Clinical report locked: Log flare-up episodes across ${plural(weeksNeeded, "week")} to meet the ${REQUIRED_WEEKS}-week rule.`;
  }

  return { unlocked, totalEpisodes, distinctWeeks, episodesNeeded, weeksNeeded, message };
}

/**
 * One flare-up log a day, for everyone. True when a flare-up is already recorded for the day being
 * logged, or one was already saved today (so back-dating cannot be used to log several in a day).
 * Dry days are not limited and do not count.
 */
export function dailyLogLimitReached(episodes: any[], logDate: Date, now: Date = new Date()): boolean {
  if (!Array.isArray(episodes)) return false;
  const target = dayKey(logDate);
  const today = dayKey(now);
  return episodes.some(ep => {
    if (ep?.is_dry_day) return false;
    const d = episodeDate(ep);
    if (d && dayKey(d) === target) return true;
    const saved = ep?.created_at ? new Date(ep.created_at) : null;
    return Boolean(saved && !isNaN(saved.getTime()) && dayKey(saved) === today);
  });
}

/**
 * One dry-day log a day, for everyone. True when a dry day is already recorded for the day being
 * logged, or one was already saved today (so back-dating cannot be used to log several in a day).
 */
export function dailyDryDayLimitReached(episodes: any[], logDate: Date, now: Date = new Date()): boolean {
  if (!Array.isArray(episodes)) return false;
  const target = dayKey(logDate);
  const today = dayKey(now);
  return episodes.some(ep => {
    if (!ep?.is_dry_day) return false;
    const d = episodeDate(ep);
    if (d && dayKey(d) === target) return true;
    const saved = ep?.created_at ? new Date(ep.created_at) : null;
    return Boolean(saved && !isNaN(saved.getTime()) && dayKey(saved) === today);
  });
}

export const DAILY_LIMIT_TITLE = "You've already logged a flare-up for this day ✨";
export const DAILY_LIMIT_MESSAGE =
  "HidroAlly keeps one flare-up entry a day so your pattern stays clear. For questions or tips right now, chat with HidroAlly.";
export const DAILY_DRY_LIMIT_TITLE = "You've already logged a dry day for this day ✨";
export const DAILY_DRY_LIMIT_MESSAGE =
  "HidroAlly keeps one dry-day entry a day so your recovery streak stays accurate.";
