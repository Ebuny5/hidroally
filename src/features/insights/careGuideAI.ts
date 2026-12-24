/**
 * careGuideAI.ts  (src/features/insights/careGuideAI.ts)
 *
 * Wording Gemini may add to the Care Guide. The app still decides everything that
 * matters: every figure, the primary/secondary reading, which pages the book has
 * and which options each page lists. Gemini only words them, and each part that
 * breaks a rule below is dropped so the built-in text stays in its place.
 */
import { plain, type InsightsVM } from "./insightsAnalytics";
import type { Guide } from "./treatmentGuide";

export interface CareGuideRequest {
  userCountry: string | null;
  episodes: number; typicalHDSS: number | null; dryDaysCount: number;
  /** e.g. "Afternoon (12 PM to 5 PM): 42% of timed episodes". */
  peakWindow: string | null;
  /** The reading the app decided; Gemini words around it and never changes it. */
  classification: string; confidence: string; appReading: string; appEvidence: string[];
  topTriggers: { name: string; percentage: number }[];
  primaryTrigger: string | null; primaryArea: string | null;
  /** The three most logged areas in Analytics order, under their Analytics names; the reading names these, never page titles. */
  topAreas: { name: string; percentage: number }[];
  pages: { pageTitle: string; loggedSubzones: string[]; episodePercentage: number; optionNames: string[] }[];
}
export interface CareGuideAI {
  summary: string | null;
  evidence: string[] | null;
  trigger: { whatHappens: string; steps: string[] } | null;
  area: { routine: string[]; before: string[] } | null;
  /** Keyed by page title. A page that broke a rule is simply absent. */
  pages: Record<string, { overview: string; options: { explanation: string; ask: string }[] }>;
}

const pct = (share: number) => Math.round(share * 100);
const short = (v: unknown, max: number) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** The Analytics summary sent for wording. No name, age, notes or single episodes leave the app. */
export function careGuideRequest(vm: InsightsVM, guide: Guide, country?: string | null): CareGuideRequest | null {
  if (vm.n < 4 || vm.pattern.lean === "too_early" || vm.pattern.confidence === "none") return null;
  const lead = vm.leader && vm.leader.id !== "no_clear_trigger" ? vm.leader : null;
  const evidence = vm.pattern.lean === "check_cause" ? vm.pattern.flags : [...vm.pattern.support, ...vm.pattern.flags];
  return {
    userCountry: short(country, 80) || null,
    episodes: vm.n, typicalHDSS: vm.typical, dryDaysCount: vm.dry.total,
    peakWindow: vm.peak ? `${vm.peak.label}: ${pct(vm.peak.share)}% of timed episodes` : null,
    classification: short(vm.pattern.title, 200), confidence: vm.pattern.confidence,
    appReading: short(vm.pattern.body, 600), appEvidence: evidence.map(x => short(plain(x), 400)).slice(0, 6),
    topTriggers: vm.triggers.filter(t => t.id !== "no_clear_trigger").slice(0, 5).map(t => ({ name: short(t.label, 80), percentage: pct(t.share) })),
    primaryTrigger: lead ? short(lead.label, 80) : null,
    primaryArea: vm.areas[0] ? short(vm.areas[0].label, 80) : null,
    topAreas: vm.areas.slice(0, 3).map(a => ({ name: short(a.label, 80), percentage: pct(a.share) })),
    pages: guide.areas.map(a => ({
      pageTitle: short(a.title, 80), loggedSubzones: (a.subzones ?? [a.title]).map(x => short(x, 80)).slice(0, 8),
      episodePercentage: pct(a.share ?? 0), optionNames: a.options.map(o => short(o.name, 120)),
    })),
  };
}

const tidy = (v: unknown) => String(v ?? "").replace(/[*#_`]/g, "").replace(/\s+/g, " ").trim();
/** A dose, a diagnosis stated as fact, or an instruction about a medicine. */
const UNSAFE = /\b\d+(?:\.\d+)?\s?(?:mg|mcg|ml|iu)\b|\byou (?:have|are suffering from) (?:primary|secondary|(?:\w+ )?hyperhidrosis)|\bdiagnos(?:is|ed) (?:of|with|is)\b|\b(?:stop|start|increase|reduce|double|skip) (?:taking |using )?(?:your |the )?(?:medicine|medication|tablets?|dose|prescription)\b/i;
/** Named medicines and brands: the guide discusses kinds of treatment, never a product. */
const DRUG = /\b(?:oxybutynin|glycopyrr\w+|propantheline|methantheline|clonidine|propranolol|alumin(?:i)?um (?:chloride|chlorohydrate)|drysol|driclor|qbrexza|sofpironium|botox|dysport|xeomin|mirad?ry)\b/i;
/** Body parts a page may name only when the person logged them (or a wider area that includes them). */
const PARTS: [RegExp, RegExp][] = [
  [/\b(?:scalp|hairline)\b/i, /scalp|head|whole body/i],
  [/\b(?:fingers?|fingernails?|nails?)\b/i, /finger|hand|whole body/i],
  [/\bpalms?\b/i, /palm|hand|whole body/i],
  [/\btoes?\b/i, /toe|whole body/i],
  [/\bsoles?\b/i, /sole|feet|foot|whole body/i],
  [/\b(?:underarms?|armpits?)\b/i, /underarm|armpit|whole body/i],
  [/\bgroin\b/i, /groin|trunk|whole body/i],
  [/\bthighs?\b/i, /thigh|whole body/i],
];
const namesUnlogged = (text: string, logged: string[]) => {
  const zones = logged.join(" | ");
  return PARTS.some(([word, covers]) => word.test(text) && !covers.test(zones));
};

/** Every percentage, HDSS grade and episode or dry-day count in the text must be one the app calculated. */
function figuresOk(text: string, req: CareGuideRequest): boolean {
  const percents = new Set([...req.pages.map(p => p.episodePercentage), ...req.topTriggers.map(t => t.percentage), ...req.topAreas.map(a => a.percentage),
    ...(req.peakWindow?.match(/\d+(?=%)/g) ?? []).map(Number)]);
  for (const m of text.matchAll(/(\d+(?:\.\d+)?)\s?(?:%|percent\b)/gi)) if (!percents.has(Number(m[1]))) return false;
  for (const m of text.matchAll(/\bHDSS\s*(?:grade\s*|of\s*)?(\d)/gi)) if (Number(m[1]) !== req.typicalHDSS) return false;
  const counts = new Set([req.episodes, req.dryDaysCount]);
  for (const m of text.matchAll(/\b(\d+)\s+(?:of\s+(?:your\s+)?\d+\s+)?(?:logged\s+|recorded\s+|timed\s+)?(?:episodes?|flare-?ups?|dry[- ]days?|logs|entries)\b/gi)) if (!counts.has(Number(m[1]))) return false;
  return true;
}
/** A percentage or a count of episodes, logs or dry days: Analytics already shows these, and both Pattern Reading and Clinical Evidence descriptions must leave them out. */
const COUNT = /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+(?:of\s+(?:your\s+)?\d+\s+)?(?:(?:total|logged|recorded|timed)\s+)*(?:episodes?|flare-?ups?|dry[- ]days?|logs|entries)\b/i;
const repeatsAnalytics = (text: string) => /%|\bper\s?cent\b/i.test(text) || COUNT.test(text);
const safe = (text: string, req: CareGuideRequest, min: number, max: number) =>
  text.length >= min && text.length <= max && !UNSAFE.test(text) && !DRUG.test(text) && figuresOk(text, req);

/** The summary may not read the pattern differently from the app. */
function agrees(summary: string, classification: string): boolean {
  const secondary = /secondary/i.test(classification), primary = /primary/i.test(classification);
  if (secondary) return /secondary/i.test(summary);
  if (primary) return !/secondary/i.test(summary);
  return !/\b(?:primary|secondary)\b/i.test(summary);
}

/** A reading may speak of medicines only when the app's own reading or the person's triggers do. */
const inventsMedicine = (text: string, req: CareGuideRequest) =>
  /\bmedic(?:ines?|ations?)\b/i.test(text) && !/medic(?:ine|ation)/i.test([req.appReading, req.classification, ...req.appEvidence, ...req.topTriggers.map(t => t.name)].join(" "));

/** The reading names every one of the top Analytics areas, under its Analytics name. */
const words = (s: string) => s.toLowerCase().replace(/&/g, " and ").split(/[^a-z]+/).filter(w => w && w !== "and");
function namesTopAreas(summary: string, req: CareGuideRequest): boolean {
  const said = new Set(words(summary));
  return req.topAreas.every(a => words(a.name).every(w => said.has(w)));
}

/** Keeps each part of the AI wording only when it stays inside the app's figures, reading, pages and options. */
export function acceptCareGuide(raw: any, req: CareGuideRequest): CareGuideAI | null {
  if (!raw || typeof raw !== "object") return null;
  const list = (xs: unknown, min: number, max: number, zones?: string[], wordsOnly = false) => {
    const items = (Array.isArray(xs) ? xs : []).map(tidy).filter(x => safe(x, req, 15, 420) && !(zones && namesUnlogged(x, zones)) && !(wordsOnly && repeatsAnalytics(x)));
    return items.length >= min ? items.slice(0, max) : null;
  };
  // The reading and its evidence speak of the areas Analytics ranks, never of a rarely logged part.
  const ranked = [...req.topAreas.map(a => a.name), ...req.pages.flatMap(p => p.loggedSubzones)];
  const text = tidy(raw.patternReading?.summary);
  const summary = safe(text, req, 40, 700) && !repeatsAnalytics(text) && agrees(text, req.classification) && !namesUnlogged(text, ranked) && namesTopAreas(text, req) && !inventsMedicine(text, req) ? text : null;
  const evidence = list(raw.clinicalEvidenceBullets, 2, 4, ranked, true);

  const cards = raw.dailyCareCards ?? {};
  const what = tidy(cards.whatHappens), steps = list(cards.preEmptiveSteps, 2, 3);
  const trigger = req.primaryTrigger && safe(what, req, 40, 600) && steps ? { whatHappens: what, steps } : null;
  const zone = req.primaryArea ? [req.primaryArea] : undefined;
  const routine = list(cards.dailyRoutine, 2, 3, zone), before = list(cards.beforeItStrikes, 2, 3, zone);
  const area = req.primaryArea && routine && before ? { routine, before } : null;

  const pages: CareGuideAI["pages"] = {};
  const seen = new Set<string>();
  for (const page of req.pages) {
    const got = (Array.isArray(raw.playbookPages) ? raw.playbookPages : []).find((p: any) => tidy(p?.pageTitle).toLowerCase() === page.pageTitle.toLowerCase());
    const options: any[] = Array.isArray(got?.options) ? got.options : [];
    if (!got || options.length !== page.optionNames.length) continue;
    const overview = tidy(got.zoneOverview);
    const written = options.map(o => ({ explanation: tidy(o?.tailoredExplanation), ask: tidy(o?.askYourDoctor).replace(/^ask your (?:doctor|dermatologist):\s*/i, "") }));
    const sameOptions = options.every((o, i) => tidy(o?.name).toLowerCase() === page.optionNames[i].toLowerCase());
    const texts = [overview, ...written.flatMap(o => [o.explanation, o.ask])];
    const ok = sameOptions && safe(overview, req, 40, 700) && written.every(o => safe(o.explanation, req, 40, 600) && safe(o.ask, req, 12, 320))
      && !texts.some(t => namesUnlogged(t, page.loggedSubzones))
      // A sentence copied from an earlier page is the boilerplate this wording exists to replace.
      && !written.some(o => seen.has(o.explanation) || seen.has(o.ask));
    if (!ok) continue;
    written.forEach(o => { seen.add(o.explanation); seen.add(o.ask); });
    pages[page.pageTitle] = { overview, options: written };
  }
  if (!summary && !evidence && !trigger && !area && !Object.keys(pages).length) return null;
  return { summary, evidence, trigger, area, pages };
}

/** The book with AI wording laid over the pages that passed; names, order and page set never change. */
export function applyCareGuide(guide: Guide, ai: CareGuideAI | null): Guide {
  if (!ai) return guide;
  return {
    ...guide,
    areas: guide.areas.map(a => {
      const page = ai.pages[a.title];
      if (!page || page.options.length !== a.options.length) return a;
      return { ...a, intro: page.overview, options: a.options.map((o, i) => ({ ...o, plain: page.options[i].explanation, ask: page.options[i].ask })) };
    }),
  };
}

/**
 * What the saved wording is tied to: how many logs the person has and which is newest.
 * It changes only when a log is added or removed, never with the date, a refresh or a new sign-in.
 */
export function episodeKey(episodes: { id?: string | null; created_at?: string | null; date?: unknown }[]): string {
  const stamp = (e: { created_at?: string | null; date?: unknown }) => String(e.created_at || e.date || "");
  const newest = episodes.reduce<typeof episodes[number] | null>((a, e) => (!a || stamp(e) > stamp(a) ? e : a), null);
  return `${episodes.length}:${newest?.id ?? "none"}`;
}
/** Gemini is asked at most twice for the same set of logs; a saved guide is never asked for again. */
export const MAX_GUIDE_ATTEMPTS = 2;
export function shouldRequestGuide(saved: { guide?: unknown; attempts?: number } | null): boolean {
  if (!saved) return true;
  return !saved.guide && (saved.attempts ?? 0) < MAX_GUIDE_ATTEMPTS;
}

/** A short fingerprint of the request: the saved wording is reused until the person's Analytics change. */
export function requestSignature(req: CareGuideRequest): string {
  const s = JSON.stringify(req); let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return `${(h >>> 0).toString(36)}-${s.length.toString(36)}`;
}
