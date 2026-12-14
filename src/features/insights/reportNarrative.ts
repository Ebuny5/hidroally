/**
 * Wording the AI may add to the doctor's report. The app calculates every figure;
 * the AI only phrases them, and anything that breaks the rules below is dropped so
 * the report falls back to its built-in text.
 */
import type { ReportContent } from "./clinicalReportPdf";

export interface ReportNarrative { narrative: string | null; selfCare: string[]; doctorQuestions: string[] }

/** The calculated facts sent for phrasing. No name, age or free-text notes leave the app. */
export function narrativeRequest(c: ReportContent): { facts: string[]; discuss: string[] } {
  const facts = [
    `Report period: ${c.period}.`,
    `${c.flareCount} flare-up episodes and ${c.dryCount} dry-day records were logged.`,
    `Severity: ${c.severityProfile}. ${c.status}`,
    c.timeNote,
    ...c.triggerRows.map(r => `Trigger ${r[0]}: logged in ${r[1]} episodes, typical ${r[2]}, type ${r[3]}.`),
    ...c.areaRows.map(r => `Area ${r[1]}: ${r[2]}.`),
    ...c.timeRows.slice(-24).map(r => `${c.timeTitle} ${r[0]}: ${r[1]}${/^\d/.test(r[1]) ? " episodes" : ""}, typical ${r[2]}, ${r[3]} dry days.`),
  ].map(f => f.slice(0, 400));
  return { facts, discuss: c.clinician.discuss.slice(0, 8).map(d => d.slice(0, 600)) };
}

const numbersIn = (text: string) => text.match(/\d+(?:\.\d+)?/g) ?? [];
const tidy = (v: unknown) => String(v ?? "").replace(/[*#_`]/g, "").replace(/\s+/g, " ").trim();
/** A dose, a diagnosis told to the patient, or an instruction about a medicine. */
const UNSAFE = /\b\d+(?:\.\d+)?\s?(?:mg|mcg|g|ml|iu)\b|\byou (?:have|are suffering from)\b|\bdiagnos(?:is|ed) (?:of|with|is)\b|\b(?:stop|start|increase|reduce|double|skip) (?:taking |using )?(?:your |the )?(?:medicine|medication|tablets?|dose|prescription)\b/i;
/** A product strength. Percentages are normal in the narrative (shares of episodes) but not in a tip or question. */
const STRENGTH = /\d\s?%/;
const CLASSIFIES = /\b(?:primary|secondary)\b/i;

/**
 * Keeps AI wording only when it stays inside the report's own figures:
 * - the narrative may contain no number that is not in the facts, and may not classify the sweating;
 * - a tip or question with a dose, a diagnosis or a medicine instruction is dropped.
 * Returns null when nothing usable is left.
 */
export function acceptNarrative(raw: any, facts: string[]): ReportNarrative | null {
  if (!raw || typeof raw !== "object") return null;
  const allowed = new Set(facts.flatMap(numbersIn));
  const text = tidy(raw.narrative);
  const narrative = text.length >= 40 && text.length <= 1200 && !CLASSIFIES.test(text) && !UNSAFE.test(text)
    && numbersIn(text).every(n => allowed.has(n)) ? text : null;
  const items = (xs: unknown, max: number) => (Array.isArray(xs) ? xs : []).map(tidy)
    .filter(x => x.length >= 10 && x.length <= max && !UNSAFE.test(x) && !STRENGTH.test(x) && !CLASSIFIES.test(x)).slice(0, 5);
  const selfCare = items(raw.selfCare, 320), doctorQuestions = items(raw.doctorQuestions, 260);
  if (!narrative && selfCare.length < 2 && doctorQuestions.length < 2) return null;
  return { narrative, selfCare: selfCare.length >= 2 ? selfCare : [], doctorQuestions: doctorQuestions.length >= 2 ? doctorQuestions : [] };
}
