/**
 * clinicalReportPdf.ts  (src/features/insights/clinicalReportPdf.ts)
 *
 * ONE dermatologist-ready clinical PDF report, used everywhere:
 *   - HidroAlly chat "Report" button  -> downloadClinicalReport({...})
 *   - Insights page "Download report" -> downloadClinicalReport({...})
 *   - Profile page "Download report"  -> downloadClinicalReport({...})
 *
 * Layout: structured A4 pages that flow with the amount logged (no fixed page count), color-coded section badges,
 * keep-together pagination (no orphaned headings or split tables), inline
 * percentage bars, a monthly/weekly vector bar chart, Body Region grouping,
 * a compact stepwise treatment discussion matrix, sex-aware safety notes,
 * and a dedicated tear-off Clinician Consultation Worksheet on the last page.
 */
import jsPDF from "jspdf";
import { Capacitor } from "@capacitor/core";
import { hdssRound, TRIGGER_INDEX, type UserProfileInput } from "./insightEngine";
import { buildInsightsViewModel, episodeTime, typicalText, plain, type InsightsVM } from "./insightsAnalytics";
import { buildGuide, groupAreasByRegion, GUIDE_SOURCES, TELL_YOUR_DERMATOLOGIST, type Guide } from "./treatmentGuide";
import { AREA_CARE, AREA_CARE_DEFAULT } from "./areaCare";
import { timeOf } from "./analyticsSeries";
import { acceptNarrative, narrativeRequest, type ReportNarrative } from "./reportNarrative";
import type { ReportFonts } from "./reportFont";
import { checkWarriorEligibility } from "@/utils/warriorEligibility";
import { supabase } from "@/integrations/supabase/client";

// ───────────────────────────── Types & Content ─────────────────────────────
/** Clinical Profile answers the person saved in the app, exactly as they chose them. */
export interface IntakeAnswers {
  onset?: string | null;
  familyHistory?: string | null;
  nightSweats?: string | null;
  onMedication?: boolean | null;
  conditions?: string[] | null;
}

export interface PatientInfo {
  name: string;
  age?: number | string | null;
  sex?: string | null;
  country?: string | null;
  diagnosis?: string | null;
  intake?: IntakeAnswers | null;
}

export interface TriggerEntry {
  label: string;
  count: number;
  share: number;
  typical: number;
  kind: string;
}

export interface TimeEntry {
  label: string;
  count: number;
  typical: number | null;
  dry: number;
}

export interface AreaEntry {
  key: string;
  region: string;
  label: string;
  count: number;
  share: number;
}

export interface WindowEntry {
  key: string;
  label: string;
  share: number;
  count: number;
}

export interface ReportContent {
  narrative?: ReportNarrative;
  patient: PatientInfo;
  reportDate: string;
  reportId: string;
  period: string;
  flareCount: number;
  dryCount: number;
  typicalGrade: number | null;
  severeShare: number;
  severityProfile: string;
  status: string;
  patternReading: string;
  summary: string[];
  reviewPoints: string[];
  triggerRows: string[][];
  triggers: TriggerEntry[];
  triggerNote: string;
  timeTitle: string;
  timeRows: string[][];
  timeEntries: TimeEntry[];
  windows: WindowEntry[];
  timeNote: string;
  areaRows: string[][];
  areas: AreaEntry[];
  selfCare: string[];
  triggerCare: string[];
  areaCareTitle: string;
  areaCareItems: string[];
  guide: Guide;
  tell: string[];
  sources: string;
  clinician: {
    facts: string[];
    notCaptured: string[];
    discuss: string[];
    keyCards: { label: string; value: string; sub: string }[];
  };
}

const KIND_LABEL: Record<string, string> = {
  thermal: "Environmental",
  emotional: "Emotional",
  physical: "Lifestyle / physical",
  systemic: "Medication / health",
  none: "No clear trigger",
};

const fmtDate = (d: Date) =>
  d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
const pc = (x: number) => `${Math.round(x * 100)}%`;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

const detectSex = (sex?: string | null): "female" | "male" | "unknown" => {
  const s = (sex || "").trim().toLowerCase();
  if (/^(f|female|woman)$/.test(s) || /female/.test(s)) return "female";
  if (/^(m|male|man)$/.test(s) || /\bmale\b/.test(s)) return "male";
  return "unknown";
};

function sexAwareTellList(sex?: string | null): string[] {
  const kind = detectSex(sex);
  return TELL_YOUR_DERMATOLOGIST
    .filter((item) => {
      if (kind === "male" && /pregnant|breastfeeding/i.test(item)) return false;
      return true;
    })
    .map((item) => {
      if (kind === "female" && /enlarged prostate/i.test(item)) {
        return "Glaucoma, trouble passing urine, or constipation (this matters for tablets).";
      }
      return item;
    });
}

export interface IntakeItem { label: string; hint?: string; /** The person's own profile answer; set only when they gave one. */ reported?: string }

const answered = (v?: string | null) => { const t = (v ?? "").trim(); return t && !/^not sure$/i.test(t) ? t : ""; };
const unsure = (v?: string | null) => /^not sure$/i.test((v ?? "").trim());

/**
 * The clinician's intake checklist. An item the person answered in their profile is marked as
 * reported in the app with their own answer; everything else stays open for the doctor.
 * Nothing is inferred: "Not sure" and unanswered both stay open.
 */
export function intakeChecklist(sex?: string | null, intake?: IntakeAnswers | null): IntakeItem[] {
  const kind = detectSex(sex);
  const open = (label: string, options: string, v?: string | null): IntakeItem =>
    answered(v) ? { label, reported: answered(v) }
      : { label, hint: unsure(v) ? `Patient not sure in app  |  ${options}` : options };
  const med = intake?.onMedication;
  const base: IntakeItem[] = [
    open("Age when sweating started", "Childhood / teens / adult", intake?.onset),
    open("Family history of heavy sweating", "Yes / No", intake?.familyHistory),
    open("Sweating during sleep (nocturnal)", "Yes / No", intake?.nightSweats),
    { label: "Bilateral & symmetric pattern", hint: "Yes / No" },
    {
      label: "Current medicines & supplements",
      hint: med === true ? "Regular medicine reported in app  |  Names: ____________"
        : med === false ? "No regular medicine reported in app  |  Supplements: ______"
          : undefined,
    },
    { label: "Prior treatments tried & response" },
    { label: "Systemic red flags (fever, weight loss)", hint: "Yes / No" },
  ];
  if (kind !== "male") {
    base.splice(4, 0, { label: "Pregnancy or breastfeeding status", hint: "Yes / No / N/A" });
  } else {
    base.push({ label: "Urinary or prostate symptoms", hint: "Yes / No" });
  }
  const conditions = (intake?.conditions ?? []).map((x) => String(x).trim()).filter(Boolean);
  const named = conditions.filter((x) => !/^none$/i.test(x));
  if (conditions.length) base.push({ label: "Known health conditions", reported: named.length ? named.join(", ") : "None" });
  return base;
}

export function patientFromProfile(p: any, user?: any): PatientInfo {
  return {
    name: p?.display_name ?? p?.full_name ?? p?.name ?? (user?.email ? String(user.email).split("@")[0] : "Patient"),
    age: p?.age ?? null,
    sex: p?.biological_sex ?? p?.sex ?? null,
    country: p?.country ?? null,
    diagnosis: p?.diagnosis_type ?? p?.diagnosis ?? p?.hyperhidrosis_type ?? null,
    intake: {
      onset: p?.onset_bracket ?? null,
      familyHistory: p?.family_history ?? null,
      nightSweats: p?.night_sweats ?? null,
      onMedication: typeof p?.on_medication === "boolean" ? p.on_medication : null,
      conditions: Array.isArray(p?.conditions) ? p.conditions : null,
    },
  };
}

export const declaredTypeFrom = (d?: string | null): UserProfileInput["declaredType"] =>
  /primary/i.test(d || "") ? "primary" : /secondary/i.test(d || "") ? "secondary" : "unsure";

export function buildReportContent(args: {
  rows: any[];
  patient: PatientInfo;
  profile?: UserProfileInput;
  now?: Date;
}): ReportContent {
  const now = args.now ?? new Date();
  const profile: UserProfileInput = { declaredType: declaredTypeFrom(args.patient.diagnosis), ...(args.profile || {}) };
  const rows = args.rows || [];
  const vm: InsightsVM = buildInsightsViewModel(rows, profile, now);
  const flare = rows.filter((r) => !r.is_dry_day);
  const dated = rows.map((r) => ({ r, t: timeOf(r) })).filter((x) => x.t) as { r: any; t: Date }[];
  const first = dated.length ? new Date(Math.min(...dated.map((x) => x.t.getTime()))) : now;
  const last = dated.length ? new Date(Math.max(...dated.map((x) => x.t.getTime()))) : now;
  const grades = flare.map((r) => Number(r.severity)).filter(Boolean);
  const severeShare = grades.length ? grades.filter((g) => g >= 3).length / grades.length : 0;
  const typ = typicalText(vm);
  const g = vm.typical ?? 0;

  const status = !g
    ? "Not enough severity data yet."
    : g >= 3
      ? `Significant impact on daily life (HDSS ${g}). Dermatology review recommended.`
      : `Mild to moderate impact (HDSS ${g}). Self-care focus. Review with a doctor if it worsens.`;

  // Summary
  const top3 = vm.areas.slice(0, 3).map((a) => `${a.label} (${pc(a.share)})`).join(", ") || "not recorded";
  const reading =
    vm.pattern.confidence === "none"
      ? "Not enough logs for a reading yet"
      : `${vm.pattern.title.replace(/\s*\(.*\)$/, "")} (${vm.pattern.confidence} confidence)`;

  const summary = [
    `Patient-reported diagnosis: ${args.patient.diagnosis || "not stated"}. Pattern reading: ${reading}.`,
    `Between ${fmtDate(first)} and ${fmtDate(last)}, the patient logged ${vm.n} flare-up episodes and ${vm.dry.total} dry days. ${typ} (HDSS 3–4 in ${pc(severeShare)} of episodes). Most frequently affected areas: ${top3}.`,
  ];

  // Clinical review flags
  const wholeBody = vm.areas.find((a) => a.key === "whole_body");
  const truncalAreas = vm.areas.filter((a) => ["chest", "back", "groin", "thighs", "neck"].includes(a.key));
  const nightShare = vm.windows.find((w) => w.key === "night")?.share ?? 0;
  const reviewPoints: string[] = [];
  if (wholeBody) {
    reviewPoints.push(`${pc(wholeBody.share)} of episodes involved whole-body sweating — screen for secondary causes.`);
  } else if (truncalAreas.length > 0 && vm.areas.length >= 3) {
    reviewPoints.push(
      `Multifocal / truncal overlap logged (${truncalAreas.map((a) => `${a.label} ${pc(a.share)}`).join(", ")}) — confirm whether secondary factors contribute.`
    );
  }
  if (vm.timedCount >= 6 && nightShare >= 0.2) {
    reviewPoints.push(`${pc(nightShare)} of timed episodes occurred between 9 PM and 5 AM — ask about sweating during sleep.`);
  }
  vm.pattern.flags
    .filter((f) => !/entire body/i.test(f))
    .forEach((f) => {
      const t = plain(f);
      if (!reviewPoints.some((x) => x.toLowerCase().includes(t.slice(0, 22).toLowerCase()))) {
        reviewPoints.push(t);
      }
    });

  // Triggers
  const triggers: TriggerEntry[] = vm.triggers.slice(0, 6).map((t) => ({
    label: t.label,
    count: t.count,
    share: t.share,
    typical: t.typical,
    kind: KIND_LABEL[TRIGGER_INDEX[t.id]?.kind ?? ""] || "User-added",
  }));
  const triggerRows = triggers.map((t) => [t.label, `${t.count} (${pc(t.share)})`, `HDSS ${t.typical}`, t.kind]);
  const triggerNote = vm.leader
    ? `${vm.leader.label} is the most consistently logged trigger (${pc(vm.leader.share)} of episodes). Logged triggers indicate association, not proof of causation.`
    : "No single trigger clearly leads in these logs. Logged triggers indicate association, not proof of causation.";

  // Temporal buckets (weekly for <=84 days, monthly for longer)
  const spanDays = Math.floor((last.getTime() - first.getTime()) / 864e5);
  const timeEntries: TimeEntry[] = [];
  const dryOf = (a: Date, b: Date) =>
    rows.filter((r) => r.is_dry_day).filter((r) => { const t = timeOf(r); return t && t >= a && t < b; }).length;
  const epsIn = (a: Date, b: Date) =>
    flare.filter((r) => { const t = episodeTime(r); return t && t >= a && t < b; });

  const pushBucket = (label: string, a: Date, b: Date) => {
    const matched = epsIn(a, b);
    const e = matched.map((r) => Number(r.severity)).filter(Boolean);
    const d = dryOf(a, b);
    timeEntries.push({
      label,
      count: matched.length,
      typical: e.length ? hdssRound(mean(e)) : null,
      dry: d,
    });
  };

  let timeTitle = "Month";
  if (spanDays > 84) {
    for (let d = new Date(first.getFullYear(), first.getMonth(), 1); d <= last; d = new Date(d.getFullYear(), d.getMonth() + 1, 1)) {
      pushBucket(d.toLocaleDateString("en-GB", { month: "short", year: "numeric" }), d, new Date(d.getFullYear(), d.getMonth() + 1, 1));
    }
  } else {
    timeTitle = "Week starting";
    for (let d = new Date(first); d <= last; d = new Date(d.getTime() + 7 * 864e5)) {
      pushBucket(fmtDate(d), d, new Date(d.getTime() + 7 * 864e5));
    }
  }

  const timeRows = timeEntries.map((t) => [
    t.label,
    t.count ? String(t.count) : "0 (none)",
    t.typical ? `HDSS ${t.typical}` : "-",
    String(t.dry),
  ]);

  const peakBucket = timeEntries.reduce<TimeEntry | null>(
    (best, cur) => (!best || cur.count > best.count ? cur : best),
    null
  );
  const peakShare = peakBucket && vm.n > 0 ? peakBucket.count / vm.n : 0;
  const spikeNote =
    peakBucket && peakBucket.count >= 5 && peakShare >= 0.35
      ? ` Notable spike: ${peakBucket.label} accounted for ${peakBucket.count} episodes (${pc(peakShare)} of total).`
      : "";

  const timeNote =
    (vm.peak
      ? `Peak time of day: ${pc(vm.peak.share)} of timed episodes occurred in the ${vm.peak.short.toLowerCase()}.`
      : vm.timedCount < 6
        ? "Time of day: not enough timed episodes to identify a peak window."
        : "Time of day: no single window clearly dominates.") + spikeNote;

  const windows: WindowEntry[] = (vm.windows || []).map((w) => ({
    key: w.key,
    label: w.short || w.label,
    count: w.count,
    share: w.share,
  }));

  // Areas grouped by body region
  const areas: AreaEntry[] = groupAreasByRegion(vm.areas).flatMap(group =>
    group.areas.map(a => ({ key: a.key, region: group.region, label: a.label, count: a.count, share: a.share })));

  const areaRows = areas.map((a) => [a.region, a.label, `${a.count} of ${vm.n} (${pc(a.share)})`]);

  // Split Self-Care cleanly into Trigger Strategies vs Area Care
  const triggerCare: string[] = [];
  vm.triggers
    .filter((t) => t.id !== "no_clear_trigger")
    .slice(0, 3)
    .forEach((t) => {
      const def = TRIGGER_INDEX[t.id];
      if (def) triggerCare.push(`${t.label}: ${plain(def.lifestyle[0])}`);
    });
  if (triggerCare.length === 0) {
    triggerCare.push("Continue logging specific triggers alongside episodes to generate targeted environmental strategies.");
  }

  const topAreas = vm.areas.slice(0, 2);
  const areaCareItems: string[] = [];
  topAreas.forEach((a) => {
    const care = AREA_CARE[a.key] ?? AREA_CARE_DEFAULT;
    areaCareItems.push(`${a.label}: ${care.care[0]}`);
  });
  areaCareItems.push(
    "Skin barrier: If using prescription or clinical-strength topicals, apply moisturiser on non-treatment nights."
  );
  const areaCareTitle =
    topAreas.length > 0 ? `Daily Care (${topAreas.map((a) => a.label).join(" & ")})` : "Daily Area Care";
  const selfCare = [...triggerCare, ...areaCareItems];

  const guide = buildGuide({ areas: vm.areas, grade: vm.typical, lean: vm.pattern.lean, linked: vm.pattern.linked, review: vm.pattern.review, episodeAreas: vm.areaSets });
  const tell = sexAwareTellList(args.patient.sex);

  const facts = [
    `${vm.n} flare-up episodes and ${vm.dry.total} dry days logged between ${fmtDate(first)} and ${fmtDate(last)}.`,
    `${typ}. HDSS 3 or 4 in ${pc(severeShare)} of episodes.`,
    `Top areas: ${vm.areas.slice(0, 5).map((a) => `${a.label} ${pc(a.share)}`).join("; ") || "not recorded"}.`,
    `Top triggers: ${vm.triggers.slice(0, 4).map((t) => `${t.label} ${pc(t.share)}`).join("; ") || "none recorded"}.`,
    `Pattern reading (logs only): ${reading}.`,
    ...reviewPoints,
  ];
  const notCaptured = intakeChecklist(args.patient.sex, args.patient.intake).filter((x) => !x.reported).map((x) => x.label);
  const discuss = [...guide.areas, ...(guide.review ? [guide.review] : [])].map((a) => `${a.title}: ${a.options.map((o) => o.name).join("; ")}.`);

  const keyCards = [
    {
      label: "LOG VOLUME & PERIOD",
      value: `${vm.n} episodes · ${vm.dry.total} dry days`,
      sub: `${fmtDate(first)} - ${fmtDate(last)}`,
    },
    {
      label: "SEVERITY PROFILE",
      value: g ? `Typically HDSS ${g}` : "Unrated",
      sub: `HDSS 3-4 in ${pc(severeShare)} of episodes`,
    },
    {
      label: "DOMINANT REGIONS",
      value: vm.areas.slice(0, 2).map((a) => `${a.label} (${pc(a.share)})`).join(", ") || "Not logged",
      sub: vm.areas.slice(2, 4).map((a) => `${a.label} ${pc(a.share)}`).join(" · ") || `${vm.areas.length} area(s) total`,
    },
    {
      label: "LEADING TRIGGER & READING",
      value: vm.leader ? `${vm.leader.label} (${pc(vm.leader.share)})` : "No clear leader",
      sub: reading,
    },
  ];

  return {
    patient: args.patient,
    reportDate: fmtDate(now),
    reportId: `HA-${Math.floor(now.getTime() / 1000).toString(36).toUpperCase()}`,
    period: dated.length ? `${fmtDate(first)} to ${fmtDate(last)}` : "No dated entries",
    flareCount: vm.n,
    dryCount: vm.dry.total,
    typicalGrade: vm.typical,
    severeShare,
    severityProfile: typ,
    status,
    patternReading: reading,
    summary,
    reviewPoints,
    triggerRows,
    triggers,
    triggerNote,
    timeTitle,
    timeRows,
    timeEntries,
    windows,
    timeNote,
    areaRows,
    areas,
    selfCare,
    triggerCare,
    areaCareTitle,
    areaCareItems,
    guide,
    tell,
    sources: GUIDE_SOURCES,
    clinician: { facts, notCaptured, discuss, keyCards },
  };
}

// ───────────────────────────── PDF Palette & Helpers ─────────────────────────────
const clean = (s: string) =>
  String(s ?? "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, "-")
    .replace(/\u2026/g, "...")
    .replace(/[\u00B7]/g, "|")
    .replace(/[^\x20-\x7E\u00A0-\u00FF\n]/g, "");

type RGB = [number, number, number];
const PURPLE_DARK: RGB = [46, 16, 101]; // #2E1065
const PURPLE: RGB = [109, 40, 217]; // #6D28D9
const LAVENDER: RGB = [245, 243, 255]; // #F5F3FF
const LAVENDER_LINE: RGB = [221, 214, 254]; // #DDD6FE
const TEAL: RGB = [15, 118, 110]; // #0F766E
const TEAL_BG: RGB = [240, 253, 250]; // #F0FDFA
const TEAL_LINE: RGB = [153, 246, 228]; // #99F6E4
const AMBER: RGB = [180, 83, 9]; // #B45309
const AMBER_BG: RGB = [255, 251, 235]; // #FFFBEB
const AMBER_LINE: RGB = [253, 230, 138]; // #FDE68A
const ROSE: RGB = [190, 18, 60]; // #BE123C
const ROSE_BG: RGB = [255, 241, 242]; // #FFF1F2
const ROSE_LINE: RGB = [254, 205, 211]; // #FECDD3
const SLATE_BG: RGB = [248, 250, 252]; // #F8FAFC
const BORDER: RGB = [226, 232, 240]; // #E2E8F0
const INK: RGB = [15, 23, 42]; // #0F172A
const BODY: RGB = [51, 65, 85]; // #334155
const GREY: RGB = [100, 116, 139]; // #64748B
const WHITE: RGB = [255, 255, 255];

const W = 595.28;
const H = 841.89;
const M = 38;
const CW = W - 2 * M;
const TOP = 76;
const BOTTOM = 48;

// Map option names into clean Stepwise Treatment Matrix columns
function matrixSlot(name: string): number {
  const n = name.toLowerCase();
  if (/check for an underlying cause/i.test(n)) return -1;
  if (/antiperspirant/i.test(n)) return 0;
  if (/iontophoresis|medicated|cream|wipes|heat treatment/i.test(n)) return 1;
  if (/botulinum/i.test(n)) return 2;
  if (/tablets/i.test(n)) return 3;
  if (/surgery/i.test(n)) return 4;
  return 1;
}

export function renderClinicalReport(c: ReportContent, fonts?: ReportFonts): jsPDF {
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  const FONT = fonts ? "ReportSans" : "helvetica";
  if (fonts) {
    doc.addFileToVFS("ReportSans-Regular.ttf", fonts.regular); doc.addFont("ReportSans-Regular.ttf", FONT, "normal");
    doc.addFileToVFS("ReportSans-Bold.ttf", fonts.bold); doc.addFont("ReportSans-Bold.ttf", FONT, "bold");
  }
  let y = TOP;

  const drawHeader = (first: boolean) => {
    doc.setFillColor(...PURPLE_DARK).rect(0, 0, W, 5, "F");
    doc.setFillColor(...PURPLE).rect(0, 0, W * 0.35, 5, "F");

    doc.setFont(FONT, "bold").setFontSize(10.5).setTextColor(...PURPLE_DARK).text("GIFTOVATE THERAPEUTICS LTD", M, 30);
    doc.setFont(FONT, "normal").setFontSize(7.8).setTextColor(...GREY).text("HidroAlly  -  Clinical Hyperhidrosis Summary", M, 41);
    if (first) {
      doc.setFont(FONT, "normal").setFontSize(7.2).setTextColor(...TEAL).text("Structured patient log export for dermatology review", M, 51);
    }

    doc.setFont(FONT, "bold").setFontSize(8.5).setTextColor(...INK).text("CONFIDENTIAL CLINICAL SUMMARY", W - M, 30, { align: "right" });
    doc.setFont(FONT, "normal").setFontSize(7.5).setTextColor(...GREY)
      .text(`Report date: ${c.reportDate}  |  ID: ${c.reportId}`, W - M, 41, { align: "right" });
    if (first) {
      doc.text("Generated by HidroAlly Clinical Intelligence", W - M, 51, { align: "right" });
    }
    doc.setDrawColor(...BORDER).setLineWidth(0.75).line(M, 59, W - M, 59);
  };

  const newPage = () => {
    doc.addPage();
    drawHeader(false);
    y = TOP;
  };

  const ensureSpace = (h: number) => {
    if (y + h > H - BOTTOM) newPage();
  };

  const splitLines = (t: string, w: number, size: number, bold = false): string[] => {
    doc.setFont(FONT, bold ? "bold" : "normal").setFontSize(size);
    return doc.splitTextToSize(clean(t), w) as string[];
  };

  const sectionHeader = (
    num: string,
    title: string,
    rightLabel?: string,
    badgeColor: RGB = PURPLE,
    minContentH = 60,
    topGap = 8
  ) => {
    const h = 21;
    // Keep heading strictly together with at least minContentH of content below it
    ensureSpace(topGap + h + 6 + minContentH);
    y += topGap;
    doc.setFillColor(...SLATE_BG).setDrawColor(...BORDER).setLineWidth(0.6)
      .roundedRect(M, y, CW, h, 4.5, 4.5, "FD");
    doc.setFillColor(...badgeColor).roundedRect(M, y, 26, h, 4.5, 4.5, "F");
    doc.rect(M + 18, y, 8, h, "F");
    doc.setFont(FONT, "bold").setFontSize(8.4).setTextColor(...WHITE)
      .text(num, M + 13, y + 13.7, { align: "center" });

    doc.setFont(FONT, "bold").setFontSize(9).setTextColor(...INK)
      .text(clean(title.toUpperCase()), M + 34, y + 13.7);

    if (rightLabel) {
      doc.setFont(FONT, "normal").setFontSize(7.2).setTextColor(...GREY)
        .text(clean(rightLabel), W - M - 10, y + 13.4, { align: "right" });
    }
    y += h + 6;
  };

  const drawBar = (x: number, barY: number, maxW: number, ratio: number, fill: RGB) => {
    const safeRatio = Math.max(0, Math.min(1, ratio));
    doc.setFillColor(226, 232, 240).roundedRect(x, barY, maxW, 6, 3, 3, "F");
    if (safeRatio > 0) {
      doc.setFillColor(...fill).roundedRect(x, barY, Math.max(5, maxW * safeRatio), 6, 3, 3, "F");
    }
  };

  // ═════════════════════════ PAGE 1: EXECUTIVE SNAPSHOT ═════════════════════════
  drawHeader(true);

  // Patient Profile Card
  const p = c.patient;
  const metaParts = [p.age ? `${p.age} yrs` : "", p.sex || "", p.country || ""].filter(Boolean).join("  |  ");
  const isSevere = (c.typicalGrade ?? 0) >= 3;
  const cardH = 68;
  doc.setFillColor(...LAVENDER).setDrawColor(...LAVENDER_LINE).setLineWidth(0.8)
    .roundedRect(M, y, CW, cardH, 8, 8, "FD");
  doc.setFillColor(...PURPLE).roundedRect(M, y, 5, cardH, 3, 3, "F");

  doc.setFont(FONT, "bold").setFontSize(13.5).setTextColor(...PURPLE_DARK)
    .text(clean(p.name), M + 16, y + 23);
  if (metaParts) {
    doc.setFont(FONT, "normal").setFontSize(9).setTextColor(...BODY)
      .text(clean(metaParts), M + 16, y + 37);
  }
  doc.setFont(FONT, "normal").setFontSize(8.2).setTextColor(...GREY)
    .text(clean(`Report period: ${c.period}   |   Self-reported diagnosis: ${p.diagnosis || "Not stated"}`), M + 16, y + 53);

  // Right status pill
  const pillText = isSevere ? `HDSS ${c.typicalGrade}  |  REVIEW RECOMMENDED` : c.typicalGrade ? `HDSS ${c.typicalGrade}  |  MILD-MODERATE` : "DATA PENDING";
  const pillFill = isSevere ? ROSE_BG : TEAL_BG;
  const pillLine = isSevere ? ROSE_LINE : TEAL_LINE;
  const pillInk = isSevere ? ROSE : TEAL;
  doc.setFont(FONT, "bold").setFontSize(7.5);
  const pillW = Math.max(138, doc.getTextWidth(pillText) + 18);
  doc.setFillColor(...pillFill).setDrawColor(...pillLine).setLineWidth(0.8)
    .roundedRect(W - M - pillW - 12, y + 20, pillW, 20, 10, 10, "FD");
  doc.setTextColor(...pillInk).text(pillText, W - M - pillW / 2 - 12, y + 33, { align: "center" });

  y += cardH + 12;

  // 4 KPI Metric Tiles
  const kpiGap = 8;
  const kpiW = (CW - kpiGap * 3) / 4;
  const kpiH = 58;
  const kpis = [
    { label: "EPISODES LOGGED", value: String(c.flareCount), sub: "Self-reported flare-ups", accent: PURPLE },
    { label: "DRY DAYS", value: String(c.dryCount), sub: "No-sweat days recorded", accent: TEAL },
    { label: "TYPICAL SEVERITY", value: c.typicalGrade ? `HDSS ${c.typicalGrade}` : "N/A", sub: isSevere ? "Frequent interference" : "Manageable baseline", accent: isSevere ? ROSE : TEAL },
    { label: "SEVERE (HDSS 3-4)", value: c.flareCount ? pc(c.severeShare) : "-", sub: "Share of rated episodes", accent: c.severeShare >= 0.5 ? ROSE : AMBER },
  ];
  kpis.forEach((k, i) => {
    const kx = M + i * (kpiW + kpiGap);
    doc.setFillColor(...WHITE).setDrawColor(...BORDER).setLineWidth(0.7)
      .roundedRect(kx, y, kpiW, kpiH, 6, 6, "FD");
    doc.setFillColor(...k.accent).roundedRect(kx, y, kpiW, 3.5, 2, 2, "F");
    doc.setFont(FONT, "bold").setFontSize(6.6).setTextColor(...GREY)
      .text(k.label, kx + 10, y + 16);
    doc.setFont(FONT, "bold").setFontSize(17).setTextColor(...INK)
      .text(k.value, kx + 10, y + 36);
    doc.setFont(FONT, "normal").setFontSize(7).setTextColor(...GREY)
      .text(k.sub, kx + 10, y + 49);
  });
  y += kpiH + 10;

  // SECTION 01: SUMMARY
  const sumLines = (c.narrative?.narrative ? [c.narrative.narrative] : c.summary).flatMap((s) => splitLines(s, CW - 24, 9.2));
  const reviewLines = c.reviewPoints.flatMap((rp) => splitLines(`- ${rp}`, CW - 30, 8.3));
  const reviewBoxH = reviewLines.length ? reviewLines.length * 11.5 + 22 : 0;
  const sumCardH = sumLines.length * 13 + (reviewBoxH ? reviewBoxH + 10 : 0) + 22;
  sectionHeader("01", "Clinical Summary", "Overview of self-reported logs", PURPLE, sumCardH, 8);

  doc.setFillColor(...WHITE).setDrawColor(...BORDER).setLineWidth(0.7)
    .roundedRect(M, y, CW, sumCardH, 6, 6, "FD");
  let sy = y + 16;
  doc.setFont(FONT, "normal").setFontSize(9.2).setTextColor(...BODY);
  sumLines.forEach((l) => {
    doc.text(l, M + 12, sy);
    sy += 13;
  });
  if (reviewBoxH) {
    sy += 4;
    doc.setFillColor(...AMBER_BG).setDrawColor(...AMBER_LINE).setLineWidth(0.6)
      .roundedRect(M + 10, sy, CW - 20, reviewBoxH, 5, 5, "FD");
    doc.setFont(FONT, "bold").setFontSize(7.4).setTextColor(...AMBER)
      .text("FLAGGED FOR CLINICAL REVIEW", M + 18, sy + 12);
    let ry = sy + 23;
    doc.setFont(FONT, "normal").setFontSize(8.3).setTextColor(...INK);
    reviewLines.forEach((l) => {
      doc.text(l, M + 18, ry);
      ry += 11.5;
    });
  }
  y += sumCardH + 10;

  // SECTION 02: TRIGGERS (with inline horizontal percentage bars)
  const trigTableH = 22 + Math.max(1, c.triggers.length) * 24 + 22;
  sectionHeader("02", "Trigger Profile", "Association only, not proof of causation", PURPLE, trigTableH, 8);
  const tCols = [165, 118, 72, 72, CW - 427];
  const tx = tCols.reduce<number[]>((acc, w, i) => [...acc, i ? acc[i - 1] + tCols[i - 1] : M], []);

  doc.setFillColor(...SLATE_BG).setDrawColor(...BORDER).setLineWidth(0.7)
    .rect(M, y, CW, 22, "FD");
  doc.setFont(FONT, "bold").setFontSize(7.5).setTextColor(...GREY);
  ["TRIGGER", "FREQUENCY", "EPISODES", "TYPICAL", "CATEGORY"].forEach((h, i) => {
    doc.text(h, tx[i] + 8, y + 14);
  });
  y += 22;

  if (c.triggers.length === 0) {
    doc.setFillColor(...WHITE).setDrawColor(...BORDER).rect(M, y, CW, 24, "FD");
    doc.setFont(FONT, "normal").setFontSize(8.8).setTextColor(...GREY)
      .text("No triggers recorded yet.", M + 10, y + 15);
    y += 24;
  } else {
    c.triggers.forEach((tr, idx) => {
      const rowH = 24;
      doc.setFillColor(...(idx % 2 === 1 ? SLATE_BG : WHITE)).setDrawColor(...BORDER).setLineWidth(0.4)
        .rect(M, y, CW, rowH, "FD");
      doc.setFont(FONT, "bold").setFontSize(8.8).setTextColor(...INK)
        .text(clean(tr.label), tx[0] + 8, y + 15, { maxWidth: tCols[0] - 12 });
      drawBar(tx[1] + 8, y + 9, tCols[1] - 42, tr.share, idx === 0 ? PURPLE : [139, 92, 246]);
      doc.setFont(FONT, "bold").setFontSize(8).setTextColor(...BODY)
        .text(pc(tr.share), tx[1] + tCols[1] - 8, y + 14.8, { align: "right" });
      doc.setFont(FONT, "normal").setFontSize(8.5).setTextColor(...BODY)
        .text(String(tr.count), tx[2] + 8, y + 15);
      doc.setFont(FONT, "bold").setFontSize(8.3).setTextColor(...(tr.typical >= 3 ? ROSE : TEAL))
        .text(`HDSS ${tr.typical}`, tx[3] + 8, y + 15);
      doc.setFont(FONT, "normal").setFontSize(7.8).setTextColor(...GREY)
        .text(clean(tr.kind), tx[4] + 8, y + 15, { maxWidth: tCols[4] - 10 });
      y += rowH;
    });
  }
  y += 6;
  doc.setFont(FONT, "normal").setFontSize(7.6).setTextColor(...GREY);
  splitLines(c.triggerNote, CW, 7.6).forEach((l) => {
    doc.text(l, M, y + 7);
    y += 10.2;
  });

  // HDSS 1-4 reference directly under the trigger table. No list of page contents:
  // the number of pages depends on how much each person has logged.
  const refH = 56;
  ensureSpace(refH + 12);
  const refY = y + 12;
  if (refY + refH <= H - BOTTOM) {
    doc.setFillColor(...SLATE_BG).setDrawColor(...BORDER).setLineWidth(0.6)
      .roundedRect(M, refY, CW, refH, 6, 6, "FD");
    doc.setFont(FONT, "bold").setFontSize(6.8).setTextColor(...PURPLE_DARK)
      .text("REFERENCE: HYPERHIDROSIS DISEASE SEVERITY SCALE (HDSS)", M + 12, refY + 13);
    const scales = [
      { g: "HDSS 1", desc: "Noticeable; never interferes with daily activities", col: TEAL },
      { g: "HDSS 2", desc: "Tolerable; sometimes interferes with daily activities", col: [14, 116, 144] as RGB },
      { g: "HDSS 3", desc: "Barely tolerable; frequently interferes with daily life", col: AMBER },
      { g: "HDSS 4", desc: "Intolerable; always interferes with daily activities", col: ROSE },
    ];
    const sw = (CW - 24) / 4;
    scales.forEach((s, i) => {
      const sx = M + 12 + i * sw;
      doc.setFillColor(...s.col).roundedRect(sx, refY + 20, 4, 25, 1.5, 1.5, "F");
      doc.setFont(FONT, "bold").setFontSize(7.2).setTextColor(...s.col)
        .text(s.g, sx + 8, refY + 27);
      doc.setFont(FONT, "normal").setFontSize(6.4).setTextColor(...BODY);
      splitLines(s.desc, sw - 12, 6.4).forEach((ln, li) => {
        doc.text(ln, sx + 8, refY + 35.5 + li * 8);
      });
    });
    y = refY + refH;
  }

  // ═════════════════════════ TIMELINE, AREAS & SELF-CARE ═════════════════════════
  // Flows on from the first page; a new page starts only when the section would not fit.
  // SECTION 03: TEMPORAL PATTERN
  sectionHeader(
    "03",
    "Temporal Pattern & Peak Timing",
    c.timeTitle === "Month" ? "Monthly distribution" : "Weekly distribution",
    TEAL,
    122, // the chart and time-of-day strip; the table below carries its heading onto the next page
    12
  );

  // Mini Vector Bar Chart
  const chartEntries = c.timeEntries.slice(-12);
  if (chartEntries.length > 0) {
    const chartH = 82;
    doc.setFillColor(...WHITE).setDrawColor(...BORDER).setLineWidth(0.7)
      .roundedRect(M, y, CW, chartH, 6, 6, "FD");
    doc.setFont(FONT, "bold").setFontSize(6.9).setTextColor(...GREY)
      .text("EPISODE FREQUENCY TIMELINE", M + 12, y + 12.5);

    const maxVal = Math.max(1, ...chartEntries.map((e) => e.count));
    const plotX = M + 20;
    const plotW = CW - 40;
    const baseY = y + chartH - 18;
    const maxBarH = 38;
    const slotW = plotW / chartEntries.length;
    const barW = Math.min(26, slotW * 0.56);

    doc.setDrawColor(...BORDER).setLineWidth(0.6).line(plotX, baseY, plotX + plotW, baseY);

    chartEntries.forEach((e, i) => {
      const cx = plotX + slotW * i + slotW / 2;
      const bh = e.count ? Math.max(4, (e.count / maxVal) * maxBarH) : 1.5;
      const isPeak = e.count === maxVal && e.count > 0;
      const col: RGB = !e.count ? BORDER : isPeak ? PURPLE : TEAL;
      doc.setFillColor(...col).roundedRect(cx - barW / 2, baseY - bh, barW, bh, 2, 2, "F");

      if (e.count > 0) {
        doc.setFont(FONT, "bold").setFontSize(7.2).setTextColor(...(isPeak ? PURPLE_DARK : BODY))
          .text(String(e.count), cx, baseY - bh - 3, { align: "center" });
      }
      const shortLbl = e.label.replace(/\s+20\d{2}$/, "");
      doc.setFont(FONT, "normal").setFontSize(6.4).setTextColor(...GREY)
        .text(shortLbl, cx, baseY + 10, { align: "center" });
    });

    doc.setFillColor(...PURPLE).circle(W - M - 108, y + 10.5, 2.3, "F");
    doc.setFont(FONT, "normal").setFontSize(6.5).setTextColor(...GREY)
      .text("Peak period", W - M - 102, y + 12.5);
    doc.setFillColor(...TEAL).circle(W - M - 50, y + 10.5, 2.3, "F");
    doc.text("Other", W - M - 44, y + 12.5);

    y += chartH + 6;
  }

  // Time-of-day strip
  if (c.windows.length > 0) {
    const wGap = 6;
    const wW = (CW - wGap * 3) / 4;
    c.windows.slice(0, 4).forEach((win, i) => {
      const wx = M + i * (wW + wGap);
      const isPeak = win.share === Math.max(...c.windows.map((x) => x.share)) && win.count > 0;
      doc.setFillColor(...(isPeak ? LAVENDER : SLATE_BG))
        .setDrawColor(...(isPeak ? LAVENDER_LINE : BORDER)).setLineWidth(0.6)
        .roundedRect(wx, y, wW, 26, 4.5, 4.5, "FD");
      doc.setFont(FONT, "bold").setFontSize(6.4).setTextColor(...(isPeak ? PURPLE : GREY))
        .text(clean(win.label.toUpperCase()), wx + 8, y + 10);
      doc.setFont(FONT, "bold").setFontSize(9).setTextColor(...INK)
        .text(`${pc(win.share)}`, wx + 8, y + 20.5);
      doc.setFont(FONT, "normal").setFontSize(6.9).setTextColor(...GREY)
        .text(`${win.count} ep`, wx + wW - 8, y + 20.5, { align: "right" });
    });
    y += 32;
  }

  // Temporal table (compact rows)
  const tmCols = [165, 115, 115, CW - 395];
  const tmx = tmCols.reduce<number[]>((acc, w, i) => [...acc, i ? acc[i - 1] + tmCols[i - 1] : M], []);
  const drawTimeHead = () => {
    doc.setFillColor(...SLATE_BG).setDrawColor(...BORDER).setLineWidth(0.6)
      .rect(M, y, CW, 17, "FD");
    doc.setFont(FONT, "bold").setFontSize(7).setTextColor(...GREY);
    [c.timeTitle.toUpperCase(), "EPISODES", "TYPICAL HDSS", "DRY DAYS"].forEach((h, i) => {
      doc.text(h, tmx[i] + 8, y + 11.2);
    });
    y += 17;
  };
  ensureSpace(17 + 16); // never leave the table heading alone at the foot of a page
  drawTimeHead();
  c.timeRows.forEach((row, idx) => {
    if (y + 16 > H - BOTTOM) {
      newPage();
      drawTimeHead();
    }
    doc.setFillColor(...(idx % 2 === 1 ? SLATE_BG : WHITE)).setDrawColor(...BORDER).setLineWidth(0.35)
      .rect(M, y, CW, 15.5, "FD");
    row.forEach((val, ci) => {
      doc.setFont(FONT, ci === 0 ? "bold" : "normal").setFontSize(7.9).setTextColor(...(ci === 0 ? INK : BODY))
        .text(clean(val), tmx[ci] + 8, y + 10.6);
    });
    y += 15.5;
  });
  y += 4;
  doc.setFont(FONT, "normal").setFontSize(7.2).setTextColor(...GREY);
  splitLines(c.timeNote, CW, 7.2).forEach((l) => {
    doc.text(l, M, y + 6.5);
    y += 9.5;
  });

  // SECTION 04: AFFECTED BODY AREAS (grouped by Body Region with inline bars)
  sectionHeader("04", "Affected Body Areas", "Grouped by clinical region", PURPLE, 100, 10);
  const aCols = [132, 138, 130, CW - 400];
  const ax = aCols.reduce<number[]>((acc, w, i) => [...acc, i ? acc[i - 1] + aCols[i - 1] : M], []);
  const drawAreaHead = () => {
    doc.setFillColor(...SLATE_BG).setDrawColor(...BORDER).setLineWidth(0.6)
      .rect(M, y, CW, 17, "FD");
    doc.setFont(FONT, "bold").setFontSize(7).setTextColor(...GREY);
    ["BODY REGION", "AREA (LOGGED)", "PREVALENCE", "EPISODES (%)"].forEach((h, i) => {
      doc.text(h, ax[i] + 8, y + 11.2);
    });
    y += 17;
  };
  drawAreaHead();
  let lastRegion = "";
  c.areas.forEach((a, idx) => {
    if (y + 16.5 > H - BOTTOM) {
      newPage();
      drawAreaHead();
      lastRegion = "";
    }
    const isNewRegion = a.region !== lastRegion;
    lastRegion = a.region;
    doc.setFillColor(...(idx % 2 === 1 ? SLATE_BG : WHITE)).setDrawColor(...BORDER).setLineWidth(0.35)
      .rect(M, y, CW, 16.5, "FD");
    if (isNewRegion && idx > 0) {
      doc.setDrawColor(...LAVENDER_LINE).setLineWidth(0.8).line(M, y, W - M, y);
    }
    doc.setFont(FONT, "bold").setFontSize(7.8).setTextColor(...PURPLE_DARK)
      .text(isNewRegion ? clean(a.region) : "", ax[0] + 8, y + 11);
    doc.setFont(FONT, "normal").setFontSize(8).setTextColor(...INK)
      .text(clean(a.label), ax[1] + 8, y + 11);
    drawBar(ax[2] + 8, y + 5.2, aCols[2] - 18, a.share, a.share >= 0.5 ? PURPLE : TEAL);
    doc.setFont(FONT, "bold").setFontSize(7.7).setTextColor(...BODY)
      .text(`${a.count}/${c.flareCount} (${pc(a.share)})`, ax[3] + 8, y + 11);
    y += 16.5;
  });

  // SECTION 05: SELF-CARE (kept strictly glued to its header!)
  const scGap = 10;
  const scW = (CW - scGap) / 2;
  const leftLines = (c.narrative?.selfCare.length ? c.narrative.selfCare : c.triggerCare).flatMap((t) => splitLines(`- ${t}`, scW - 22, 7.8));
  const rightLines = c.areaCareItems.flatMap((t) => splitLines(`- ${t}`, scW - 22, 7.8));
  const scH = Math.max(leftLines.length, rightLines.length) * 10.4 + 30;
  sectionHeader("05", "Self-Care by Trigger & Area", "Patient daily comfort strategies", TEAL, scH + 4, 12);

  doc.setFillColor(...LAVENDER).setDrawColor(...LAVENDER_LINE).setLineWidth(0.7)
    .roundedRect(M, y, scW, scH, 6, 6, "FD");
  doc.setFont(FONT, "bold").setFontSize(7.4).setTextColor(...PURPLE_DARK)
    .text("TRIGGER STRATEGIES", M + 11, y + 14);
  let ly = y + 25;
  doc.setFont(FONT, "normal").setFontSize(7.8).setTextColor(...BODY);
  leftLines.forEach((l) => { doc.text(l, M + 11, ly); ly += 10.4; });

  const rx = M + scW + scGap;
  doc.setFillColor(...TEAL_BG).setDrawColor(...TEAL_LINE).setLineWidth(0.7)
    .roundedRect(rx, y, scW, scH, 6, 6, "FD");
  doc.setFont(FONT, "bold").setFontSize(7.4).setTextColor(...TEAL)
    .text(clean(c.areaCareTitle.toUpperCase()), rx + 11, y + 14, { maxWidth: scW - 20 });
  let ry = y + 25;
  doc.setFont(FONT, "normal").setFontSize(7.8).setTextColor(...BODY);
  rightLines.forEach((l) => { doc.text(l, rx + 11, ry); ry += 10.4; });

  y += scH + 10;

  if (c.narrative?.doctorQuestions.length) {
    const questionLines = c.narrative.doctorQuestions.flatMap(q => splitLines(`- ${q}`, CW - 24, 8));
    const questionH = questionLines.length * 11 + 26;
    ensureSpace(questionH + 8);
    doc.setFillColor(...TEAL_BG).roundedRect(M, y, CW, questionH, 6, 6, "F");
    doc.setFont(FONT, "bold").setFontSize(8).setTextColor(...TEAL).text("QUESTIONS FROM YOUR LOGS", M + 12, y + 14);
    doc.setFont(FONT, "normal").setFontSize(8).setTextColor(...BODY);
    questionLines.forEach((line, i) => doc.text(line, M + 12, y + 26 + i * 11));
    y += questionH + 8;
  }

  // ═════════════════════════ TREATMENT DISCUSSION MATRIX ═════════════════════════
  // No forced page break: a break here once left a page nearly empty after the questions box.
  sectionHeader("06", "Treatment Discussion Guide", "Options to review with a dermatologist", TEAL, 110, 6);

  // Disclaimer Banner
  const discLines = splitLines(
    "For discussion with a dermatologist only. Not a prescription or self-treatment plan. Options follow stepwise clinical guidance for primary focal hyperhidrosis (AAFP & Merck Manual); local licensing and availability vary by country.",
    CW - 26,
    7.8,
    true
  );
  const discH = discLines.length * 10.2 + 12;
  doc.setFillColor(...AMBER_BG).setDrawColor(...AMBER_LINE).setLineWidth(0.8)
    .roundedRect(M, y, CW, discH, 5, 5, "FD");
  doc.setFillColor(...AMBER).roundedRect(M, y, 4.5, discH, 2, 2, "F");
  doc.setFont(FONT, "bold").setFontSize(7.8).setTextColor(...AMBER);
  discLines.forEach((l, i) => doc.text(l, M + 13, y + 12 + i * 10.2));
  y += discH + 7;

  doc.setFont(FONT, "normal").setFontSize(8.2).setTextColor(...BODY);
  splitLines(c.guide.tier, CW, 8.2).forEach((l) => {
    doc.text(l, M, y + 7);
    y += 10.8;
  });
  y += 5;

  // Compact Stepwise Matrix Table
  const mxCols = [92, 84, 96, 84, 82, CW - 438];
  const mxx = mxCols.reduce<number[]>((acc, w, i) => [...acc, i ? acc[i - 1] + mxCols[i - 1] : M], []);
  const mxHeaders = ["BODY ZONE", "STEP 1\nTOPICAL", "STEP 2\nDEVICE / WIPES", "STEP 3\nINJECTABLE", "STEP 4\nORAL", "LAST\nRESORT"];

  const drawMatrixHead = () => {
    doc.setFillColor(...PURPLE_DARK).rect(M, y, CW, 24, "F");
    doc.setFont(FONT, "bold").setFontSize(6.5).setTextColor(...WHITE);
    mxHeaders.forEach((h, i) => {
      h.split("\n").forEach((ln, li) => doc.text(ln, mxx[i] + 6, y + 9.5 + li * 8.5));
    });
    y += 24;
  };
  drawMatrixHead();

  [...c.guide.areas, ...(c.guide.review ? [c.guide.review] : [])].forEach((area, idx) => {
    const checkCause = area.options.some((o) => matrixSlot(o.name) === -1);
    const slots: string[] = ["-", "-", "-", "-", "-"];
    area.options.forEach((o) => {
      const s = matrixSlot(o.name);
      if (s >= 0 && s < 5) {
        const short = /antiperspirant/i.test(o.name)
          ? "Rx antiperspirant"
          : /iontophoresis/i.test(o.name)
            ? "Iontophoresis"
            : /cream|wipes|medicated/i.test(o.name)
              ? "Topical cream/wipes"
              : /heat/i.test(o.name)
                ? "Heat therapy"
                : /botulinum/i.test(o.name)
                  ? "Botulinum toxin"
                  : /tablets/i.test(o.name)
                    ? "Oral tablets"
                    : /surgery/i.test(o.name)
                      ? "Nerve surgery"
                      : o.name;
        slots[s] = slots[s] === "-" ? short : `${slots[s]} / ${short}`;
      }
    });

    const titleLines = splitLines(area.title, mxCols[0] - 12, 8, true);
    const slotLines = slots.map((val, si) => splitLines(val, mxCols[si + 1] - 10, 7, val !== "-"));
    const rowH = Math.max(checkCause ? 29 : 23, titleLines.length * 9 + (checkCause ? 18 : 10), ...slotLines.map(lines => lines.length * 8.2 + 12));
    if (y + rowH > H - BOTTOM) { newPage(); drawMatrixHead(); } // a table carried over keeps its column headings
    doc.setFillColor(...(idx % 2 === 1 ? SLATE_BG : WHITE)).setDrawColor(...BORDER).setLineWidth(0.5)
      .rect(M, y, CW, rowH, "FD");
    doc.setFont(FONT, "bold").setFontSize(8).setTextColor(...PURPLE_DARK)
      .text(titleLines, mxx[0] + 6, y + 12, { lineHeightFactor: 1.12 });
    if (checkCause) {
      doc.setFont(FONT, "bold").setFontSize(6.2).setTextColor(...AMBER)
        .text("Rule out cause first", mxx[0] + 6, y + 12 + titleLines.length * 9);
    }
    slots.forEach((val, si) => {
      const isFilled = val !== "-";
      const ls = slotLines[si];
      doc.setFont(FONT, isFilled ? "bold" : "normal").setFontSize(7)
        .setTextColor(...(isFilled ? TEAL : GREY));
      ls.forEach((ln, li) => doc.text(ln, mxx[si + 1] + 6, y + 12 + li * 8.2));
    });
    y += rowH;
  });

  y += 12;
  // Unique Option Guide (pairs + full-width trailing odd card so zero awkward gap!)
  const uniqueOptions: { name: string; plain: string; ask: string }[] = [];
  const seenOpts = new Set<string>();
  [...c.guide.areas, ...(c.guide.review ? [c.guide.review] : [])].forEach((area) => {
    area.options.forEach((o) => {
      if (!seenOpts.has(o.name)) {
        seenOpts.add(o.name);
        uniqueOptions.push({ name: o.name, plain: plain(o.plain), ask: o.ask });
      }
    });
  });

  doc.setFont(FONT, "bold").setFontSize(8.2).setTextColor(...INK)
    .text("OPTION OVERVIEW & QUESTIONS TO ASK YOUR DERMATOLOGIST", M, y);
  y += 8;

  const optGap = 8;
  const optW = (CW - optGap) / 2;
  for (let i = 0; i < uniqueOptions.length; i += 2) {
    const pair = uniqueOptions.slice(i, i + 2);
    const isSingle = pair.length === 1;
    const cardW = isSingle ? CW : optW;
    const heights = pair.map((o) => {
      const pl = splitLines(o.plain, cardW - 18, 7.2);
      const al = splitLines(`Ask: ${o.ask}`, cardW - 18, 7, true);
      return 18 + pl.length * 9.1 + al.length * 8.8 + 8;
    });
    const rowH = Math.max(...heights);
    ensureSpace(rowH + 5);

    pair.forEach((o, j) => {
      const ox = M + j * (optW + optGap);
      doc.setFillColor(...WHITE).setDrawColor(...BORDER).setLineWidth(0.6)
        .roundedRect(ox, y, cardW, rowH, 5, 5, "FD");
      doc.setFont(FONT, "bold").setFontSize(8).setTextColor(...PURPLE_DARK)
        .text(clean(`${i + j + 1}. ${o.name}`), ox + 9, y + 12, { maxWidth: cardW - 16 });
      let oy = y + 21;
      doc.setFont(FONT, "normal").setFontSize(7.2).setTextColor(...BODY);
      splitLines(o.plain, cardW - 18, 7.2).forEach((l) => { doc.text(l, ox + 9, oy); oy += 9.1; });
      oy += 1.5;
      doc.setFont(FONT, "bold").setFontSize(7).setTextColor(...TEAL);
      splitLines(`Ask: ${o.ask}`, cardW - 18, 7, true).forEach((l) => { doc.text(l, ox + 9, oy); oy += 8.8; });
    });
    y += rowH + 5;
  }

  // Sex-aware Safety Checklist box
  y += 6;
  const tellLines = c.tell.flatMap((t) => splitLines(`- ${t}`, CW - 24, 7.5));
  const tellH = tellLines.length * 10 + 24;
  ensureSpace(tellH + 14);

  doc.setFillColor(...ROSE_BG).setDrawColor(...ROSE_LINE).setLineWidth(0.7)
    .roundedRect(M, y, CW, tellH, 6, 6, "FD");
  doc.setFont(FONT, "bold").setFontSize(7.3).setTextColor(...ROSE)
    .text("SAFETY & MEDICAL HISTORY TO SHARE BEFORE PRESCRIBING", M + 11, y + 13);
  let ty = y + 23;
  doc.setFont(FONT, "normal").setFontSize(7.5).setTextColor(...INK);
  tellLines.forEach((l) => { doc.text(l, M + 11, ty); ty += 10; });
  y += tellH + 6;

  doc.setFont(FONT, "normal").setFontSize(7).setTextColor(...GREY)
    .text(clean(c.sources), M, y + 6, { maxWidth: CW });

  // ═════════════════════════ CLINICIAN WORKSHEET ═════════════════════════
  ensureSpace(590);

  doc.setFillColor(...PURPLE_DARK).roundedRect(M, y, CW, 44, 7, 7, "F");
  doc.setFont(FONT, "bold").setFontSize(12).setTextColor(...WHITE)
    .text("FOR THE CONSULTING CLINICIAN", M + 14, y + 19);
  doc.setFont(FONT, "normal").setFontSize(8.2).setTextColor(221, 214, 254)
    .text("Consultation worksheet  |  Patient-logged data is self-reported and unverified  |  Not a diagnosis", M + 14, y + 33);
  y += 56;

  // Compact 2x2 Key Facts Strip
  const kcGap = 8;
  const kcW = (CW - kcGap) / 2;
  const kcH = 44;
  c.clinician.keyCards.forEach((k, i) => {
    const col = i % 2;
    const row = Math.floor(i / 2);
    const kx = M + col * (kcW + kcGap);
    const ky = y + row * (kcH + 7);
    doc.setFillColor(...SLATE_BG).setDrawColor(...BORDER).setLineWidth(0.6)
      .roundedRect(kx, ky, kcW, kcH, 5, 5, "FD");
    doc.setFont(FONT, "bold").setFontSize(6.6).setTextColor(...PURPLE)
      .text(k.label, kx + 10, ky + 13);
    doc.setFont(FONT, "bold").setFontSize(9.5).setTextColor(...INK)
      .text(clean(k.value), kx + 10, ky + 26, { maxWidth: kcW - 18 });
    doc.setFont(FONT, "normal").setFontSize(7.2).setTextColor(...GREY)
      .text(clean(k.sub), kx + 10, ky + 37, { maxWidth: kcW - 18 });
  });
  y += kcH * 2 + 18;

  if (c.reviewPoints.length > 0) {
    const rfLines = c.reviewPoints.flatMap((r) => splitLines(`- ${r}`, CW - 24, 8));
    const rfH = rfLines.length * 11 + 22;
    doc.setFillColor(...AMBER_BG).setDrawColor(...AMBER_LINE).setLineWidth(0.6)
      .roundedRect(M, y, CW, rfH, 5, 5, "FD");
    doc.setFont(FONT, "bold").setFontSize(7.2).setTextColor(...AMBER)
      .text("PATTERN FLAGS TO CLARIFY", M + 10, y + 12.5);
    let rfy = y + 23;
    doc.setFont(FONT, "normal").setFontSize(8).setTextColor(...INK);
    rfLines.forEach((l) => { doc.text(l, M + 10, rfy); rfy += 11; });
    y += rfH + 10;
  }

  const intakeItems = intakeChecklist(c.patient.sex, c.patient.intake);
  sectionHeader(
    "A",
    "Clinical Intake Checklist",
    intakeItems.some((x) => x.reported) ? "Ticked = reported by patient in app  |  Confirm and complete the rest" : "Not captured by app  |  Tick or annotate during visit",
    PURPLE, 120, 4
  );
  const inGap = 10;
  const inW = (CW - inGap) / 2;
  const inRows = Math.ceil(intakeItems.length / 2);
  for (let r = 0; r < inRows; r++) {
    for (let col = 0; col < 2; col++) {
      const item = intakeItems[r * 2 + col];
      if (!item) continue;
      const ix = M + col * (inW + inGap);
      const iy = y;
      doc.setFillColor(...WHITE).setDrawColor(...BORDER).setLineWidth(0.5)
        .roundedRect(ix, iy, inW, 30, 4, 4, "FD");
      if (item.reported) {
        // Filled box with a drawn tick: the report typeface is a subset without a check glyph.
        doc.setFillColor(...TEAL).setDrawColor(...TEAL).setLineWidth(0.8).rect(ix + 9, iy + 9, 10, 10, "FD");
        doc.setDrawColor(...WHITE).setLineWidth(1.3)
          .line(ix + 11.2, iy + 14.2, ix + 13.4, iy + 16.6).line(ix + 13.4, iy + 16.6, ix + 17, iy + 11.4);
      } else {
        doc.setDrawColor(...GREY).setLineWidth(0.8).rect(ix + 9, iy + 9, 10, 10, "S");
      }
      doc.setFont(FONT, "bold").setFontSize(7.8).setTextColor(...INK)
        .text(clean(item.label), ix + 25, iy + 13.5, { maxWidth: inW - 32 });
      if (item.reported) {
        const line = splitLines(`Reported in app: ${item.reported}`, inW - 34, 6.8, true)[0];
        doc.setFont(FONT, "bold").setFontSize(6.8).setTextColor(...TEAL).text(line, ix + 25, iy + 23.5);
      } else {
        doc.setFont(FONT, "normal").setFontSize(6.8).setTextColor(...GREY)
          .text(clean(item.hint || "Notes: ____________________________"), ix + 25, iy + 23.5);
      }
    }
    y += 35;
  }

  y += 4;
  sectionHeader("B", "Clinician Assessment, Diagnosis & Prescription Plan", "Handwritten or tablet notes", TEAL, 140, 6);
  const notesH = Math.max(185, H - BOTTOM - y - 24);
  doc.setFillColor(...WHITE).setDrawColor(...BORDER).setLineWidth(0.8)
    .roundedRect(M, y, CW, notesH, 6, 6, "FD");
  const lineGap = 22;
  doc.setDrawColor(232, 236, 242).setLineWidth(0.5);
  for (let ly2 = y + 26; ly2 < y + notesH - 36; ly2 += lineGap) {
    doc.line(M + 14, ly2, W - M - 14, ly2);
  }
  const sigY = y + notesH - 20;
  doc.setDrawColor(...GREY).setLineWidth(0.6);
  doc.line(M + 14, sigY, M + 215, sigY);
  doc.line(M + 235, sigY, M + 365, sigY);
  doc.line(M + 385, sigY, W - M - 14, sigY);
  doc.setFont(FONT, "normal").setFontSize(6.8).setTextColor(...GREY);
  doc.text("Clinician Name / Signature / Stamp", M + 14, sigY + 9);
  doc.text("Date", M + 235, sigY + 9);
  doc.text("Follow-up Review Date", M + 385, sigY + 9);
  y += notesH + 10;

  doc.setFont(FONT, "normal").setFontSize(7.2).setTextColor(...GREY)
    .text("Patient note: Locate a certified dermatologist near you using Specialist Radar inside the HidroAlly app.", M, y + 4);

  // ═════════════════════════ SINGLE-LINE FOOTERS ON EVERY PAGE ═════════════════════════
  const total = doc.getNumberOfPages();
  for (let i = 1; i <= total; i++) {
    doc.setPage(i);
    doc.setDrawColor(...BORDER).setLineWidth(0.6).line(M, H - 36, W - M, H - 36);
    doc.setFont(FONT, "normal").setFontSize(6.8).setTextColor(...GREY);
    doc.text(
      clean(`HidroAlly  |  Giftovate Therapeutics Ltd  |  hidroally.com  |  Generated ${c.reportDate}  |  Educational support only, not a diagnosis. CONFIDENTIAL.`),
      M,
      H - 24
    );
    doc.setFont(FONT, "bold").setFontSize(7).setTextColor(...PURPLE_DARK)
      .text(`Page ${i} of ${total}`, W - M, H - 24, { align: "right" });
  }

  return doc;
}

async function requestNarrative(c: ReportContent): Promise<ReportNarrative | null> {
  try {
    if (typeof navigator !== "undefined" && navigator.onLine === false) return null;
    const { data } = await supabase.auth.getSession();
    if (!data.session) return null;
    const request = narrativeRequest(c);
    const res: any = await Promise.race([
      supabase.functions.invoke("generate-report-narrative", { body: request }),
      new Promise(resolve => setTimeout(() => resolve(null), 15000)),
    ]);
    if (!res || res.error) return null;
    return acceptNarrative(res.data, request.facts);
  } catch { return null; }
}

export interface ClinicalReportSaveResult {
  fileName: string;
  uri?: string;
  blobUrl?: string;
  locationLabel: string;
  open: () => void;
}

interface HidroAllyFilesBridge {
  saveAndNotifyPdf?: (base64Data: string, fileName: string) => string;
  openSavedPdf?: (uri: string) => void;
}

function getNativeFilesBridge(): HidroAllyFilesBridge | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { HidroAllyFiles?: HidroAllyFilesBridge }).HidroAllyFiles;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function openBlobUrl(url: string) {
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

async function saveAndPrepareOpen(doc: jsPDF, fileName: string): Promise<ClinicalReportSaveResult> {
  const bridge = getNativeFilesBridge();
  const isNative = Capacitor.isNativePlatform();

  // 1) Android native app with Downloads/HidroAlly + notification bridge.
  if (bridge?.saveAndNotifyPdf) {
    const base64 = arrayBufferToBase64(doc.output("arraybuffer"));
    const rawResult = bridge.saveAndNotifyPdf(base64, fileName);
    const parsed = JSON.parse(rawResult || "{}") as {
      ok?: boolean;
      uri?: string;
      path?: string;
      error?: string;
    };
    if (!parsed.ok || !parsed.uri) {
      throw new Error(parsed.error || "Could not save the PDF report to Downloads.");
    }
    const savedUri = parsed.uri;
    return {
      fileName,
      uri: savedUri,
      locationLabel: parsed.path || "Downloads/HidroAlly",
      open: () => bridge.openSavedPdf?.(savedUri),
    };
  }

  const blob = doc.output("blob");

  // 2) Older installed native shell (before native bridge update): offer Share Sheet instead of faking success.
  if (isNative) {
    const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
    if (typeof File !== "undefined" && typeof nav.share === "function") {
      const pdfFile = new File([blob], fileName, { type: "application/pdf" });
      if (!nav.canShare || nav.canShare({ files: [pdfFile] })) {
        await nav.share({ files: [pdfFile], title: "HidroAlly Clinical Report" });
        return {
          fileName,
          locationLabel: "your chosen app",
          open: () => {
            void nav.share({ files: [pdfFile], title: "HidroAlly Clinical Report" }).catch(() => undefined);
          },
        };
      }
    }
    throw new Error("Please update the HidroAlly app to save PDF reports directly to your phone's Downloads.");
  }

  // 3) Standard web browser (keep blob URL alive so tapping "Open PDF" opens it right away).
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = blobUrl;
  link.download = fileName;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  // Clean up object URL after 5 minutes to avoid leaking memory.
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 5 * 60 * 1000);

  return {
    fileName,
    blobUrl,
    locationLabel: "your Downloads folder",
    open: () => openBlobUrl(blobUrl),
  };
}

async function createReport(args: { rows: any[]; patient: PatientInfo; profile?: UserProfileInput }): Promise<ClinicalReportSaveResult> {
  const eligibility = checkWarriorEligibility(args.rows || []);
  if (!eligibility.unlocked) {
    throw new Error(eligibility.message);
  }

  const content = buildReportContent(args);
  const [narrative, fonts] = await Promise.all([
    requestNarrative(content),
    import("./reportFont").then(m => m.loadReportFonts()).catch(() => null),
  ]);
  const doc = renderClinicalReport({ ...content, narrative: narrative ?? undefined }, fonts ?? undefined);
  const d = new Date(); const stamp = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}`;
  const fileName = `HidroAlly_Clinical_Report_${clean(content.patient.name).replace(/\s+/g, "_")}_${stamp}.pdf`;
  return saveAndPrepareOpen(doc, fileName);
}

let inFlight: Promise<ClinicalReportSaveResult> | null = null;
/** Builds and saves the report. A second tap while one is being prepared joins the first instead of making two files. */
export function downloadClinicalReport(args: { rows: any[]; patient: PatientInfo; profile?: UserProfileInput }): Promise<ClinicalReportSaveResult> {
  inFlight ??= createReport(args).finally(() => { inFlight = null; });
  return inFlight;
}
