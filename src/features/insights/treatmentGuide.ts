/**
 * treatmentGuide.ts  (src/features/insights/treatmentGuide.ts)
 *
 * TREATMENT DISCUSSION GUIDE: options a patient can talk through with a
 * dermatologist. It never gives doses, strengths, schedules or "start this"
 * instructions. Order follows stepwise guidance for primary focal hyperhidrosis
 * (e.g. AAFP; Merck Manual): antiperspirant first, then iontophoresis for
 * hands/feet, botulinum toxin, topical anticholinergics, tablets, last-resort surgery.
 * Licensing and availability differ by country, so every option ends with a
 * question to ask. HAVE A DERMATOLOGIST REVIEW THIS TEXT BEFORE LAUNCH.
 */
export interface TreatmentOption { name: string; plain: string; ask: string }
export interface AreaGuide {
  cluster: string; title: string; intro: string; options: TreatmentOption[]; key?: string; count?: number;
  /** Clinical page title, e.g. "Facial Hyperhidrosis Options". */ heading?: string;
  /** Every area name this patient logged that the page covers, most logged first. */ subzones?: string[];
  /** Share of flare-ups (0 to 1) involving any of those areas, counted once per episode. */ share?: number;
}

const ANTIPERSPIRANT: TreatmentOption = {
  name: "Prescription-strength antiperspirant",
  plain: "A stronger version of the antiperspirant sold in shops, usually put on dry skin at night. It is often the first step.",
  ask: "Which product and strength suit my skin, and how long before we know if it works?",
};
const IONTO = (part: string): TreatmentOption => ({
  name: "Iontophoresis",
  plain: `Your ${part} rest in shallow water while a very mild electric current passes through. It reduces sweating for many people, but sessions must continue to keep the effect.`,
  ask: "Can I have sessions at a clinic, or use a home device? Is it safe with my health history?",
});
const BOTOX = (note: string): TreatmentOption => ({
  name: "Botulinum toxin injections",
  plain: `Tiny injections that block the nerve signal to the sweat glands. The effect wears off, so they are repeated. ${note}`,
  ask: "Is this available and affordable where I live, and how often would I need it?",
});
const TABLETS: TreatmentOption = {
  name: "Tablets that dampen the nerve signal",
  plain: "Medicines your doctor can prescribe if other options have not worked or several areas are affected. They can cause a dry mouth and other side effects, and are not suitable for everyone.",
  ask: "Are these safe with my health conditions, and in hot weather?",
};
const CAUSE_FIRST: TreatmentOption = {
  name: "A check for an underlying cause",
  plain: "Sweating on the chest, back, groin or thighs, or over the whole body, is first checked for causes such as medicines, thyroid, blood sugar or hormones. Treating the cause often helps most.",
  ask: "Which tests or medicine reviews should I have first?",
};

const MEDICINE_REVIEW: TreatmentOption = {
  name: "A review of your medicines",
  plain: "Some medicines, including some for blood pressure, diabetes, mood and pain, can cause sweating as a side effect. Your doctor can check whether the timing, the dose or an alternative would help. Never stop or change a prescribed medicine on your own.",
  ask: "Could any of my medicines or supplements be adding to my sweating?",
};

const MILD_ANTIPERSPIRANT: TreatmentOption = { ...ANTIPERSPIRANT, plain: "Often used on more sensitive skin too, but at a gentler strength, because strong products can irritate. Your dermatologist will choose what suits you." };
const TOPICAL_MEDICINE: TreatmentOption = {
  name: "Medicated cream or wipes",
  plain: "Products that block the nerve signal in the skin where they are used. For some areas they are used off-label, meaning outside the product's official approval, so ask your dermatologist.",
  ask: "Could a topical medicine like this work for this area, and how is it used safely?",
};
const NERVE_SURGERY: TreatmentOption = { name: "Nerve surgery (last resort)", plain: "An operation on the nerves that trigger sweating. It is considered only when everything else has failed, because it can cause new sweating in other parts of the body.", ask: "What are the risks, and who would do this safely near me?" };
const HEAT_TREATMENT: TreatmentOption = { name: "In-clinic heat treatments", plain: "Procedures that use energy to reduce the sweat glands under the arms. They are done by a trained clinician, and not every clinic offers them.", ask: "Is this offered near me, and what is the recovery like?" };
const WIPES: TreatmentOption = { name: "Medicated wipes or creams", plain: "Products that block the nerve signal in the skin where they are applied. Availability differs a lot between countries.", ask: "Is a product like this available here, and would it suit me?" };

/** One guide per area the patient actually logged (keys match canonArea). */
const G = (title: string, intro: string, options: TreatmentOption[]): AreaGuide => ({ cluster: title, title, intro, options });
export const AREA_GUIDES: Record<string, AreaGuide> = {
  palms: G("Palms", "For the palms, doctors usually start with an antiperspirant and often move to iontophoresis if that is not enough.", [ANTIPERSPIRANT, IONTO("hands"), BOTOX("Injections in the palms can be uncomfortable."), TABLETS, NERVE_SURGERY]),
  hands: G("Hands", "For the hands, the same first steps as for the palms are usually discussed.", [ANTIPERSPIRANT, IONTO("hands"), BOTOX("Injections in the hands can be uncomfortable."), TABLETS]),
  fingers: G("Fingers", "Sweating on the fingers is usually treated like palm sweating.", [ANTIPERSPIRANT, IONTO("hands"), BOTOX("Injections near the fingers can be uncomfortable."), TABLETS]),
  feet_soles: G("Feet & soles", "For the feet, the same first steps as for the hands are usually discussed.", [ANTIPERSPIRANT, IONTO("feet"), BOTOX("Injections in the soles can be uncomfortable."), TABLETS]),
  toes: G("Toes", "Sweating between the toes is usually treated like foot sweating.", [ANTIPERSPIRANT, IONTO("feet"), TABLETS]),
  underarms: G("Underarms", "Underarms have the widest choice of options, so it is worth asking what is available locally.", [ANTIPERSPIRANT, WIPES, BOTOX("It is one of the better-studied uses of this treatment."), HEAT_TREATMENT, TABLETS]),
  face: G("Face", "Facial skin is more sensitive than the skin elsewhere, so your dermatologist will usually choose gentler versions of treatments or a different route.", [MILD_ANTIPERSPIRANT, TOPICAL_MEDICINE, BOTOX("On the face, your doctor will explain the specific risks."), TABLETS]),
  face_scalp: G("Face & scalp", "Facial skin is sensitive, and the scalp has hair, so your dermatologist will choose products that suit each.", [MILD_ANTIPERSPIRANT, TOPICAL_MEDICINE, BOTOX("On the face and forehead, your doctor will explain the specific risks."), TABLETS]),
  scalp: G("Scalp", "The scalp has hair, so your dermatologist will choose products that work on hair-bearing skin.", [TOPICAL_MEDICINE, BOTOX("On the scalp and forehead, your doctor will explain the specific risks."), TABLETS]),
  head: G("Head", "Your dermatologist will choose gentler products for the skin of the head.", [TOPICAL_MEDICINE, BOTOX("Your doctor will explain the specific risks for this area."), TABLETS]),
  neck: G("Neck", "The skin of the neck is thin and can be sensitive.", [MILD_ANTIPERSPIRANT, TOPICAL_MEDICINE, TABLETS]),
  trunk: G("Trunk", "The trunk is the whole torso, front and back. Sweating here is common in heat, so doctors usually look for causes first.", [CAUSE_FIRST, ANTIPERSPIRANT, TOPICAL_MEDICINE, TABLETS]),
  chest: G("Chest", "Sweating here is common in heat, so doctors usually look for causes first.", [CAUSE_FIRST, ANTIPERSPIRANT, TOPICAL_MEDICINE, TABLETS]),
  back: G("Back", "Sweating here is common in heat, so doctors usually look for causes first.", [CAUSE_FIRST, ANTIPERSPIRANT, TOPICAL_MEDICINE, TABLETS]),
  groin: G("Groin", "Sweating here is common in heat and from friction, so doctors usually look for causes first.", [CAUSE_FIRST, ANTIPERSPIRANT]),
  thighs: G("Thighs", "Sweating here is common in heat and from friction, so doctors usually look for causes first.", [CAUSE_FIRST, ANTIPERSPIRANT]),
  whole_body: G("Whole body", "Sweating all over the body is usually checked for a cause before any treatment is chosen.", [CAUSE_FIRST, MEDICINE_REVIEW, TABLETS]),
};
/** An area the patient typed or picked that has no guide of its own still gets a full page. */
const otherArea = (label: string): AreaGuide => G(label,
  `There is no single standard route for the ${label.toLowerCase()}, so your dermatologist will choose based on your skin and how much the sweating affects you.`,
  [ANTIPERSPIRANT, TOPICAL_MEDICINE, TABLETS]);
const CAUSE_REVIEW: AreaGuide = G("Checking for an underlying cause",
  "Your logs have details a doctor will usually want to look into, alongside care for the areas you logged.",
  [CAUSE_FIRST, MEDICINE_REVIEW]);

/** Clinical name of each logged area for its page title; the logged name itself stays on the line above the title. */
const CLINICAL_AREA: Record<string, string> = {
  palms: "Palmar", hands: "Palmar (Hand)", fingers: "Digital (Finger)", feet_soles: "Plantar", toes: "Plantar (Toe)", underarms: "Axillary",
  face: "Facial", face_scalp: "Craniofacial", scalp: "Scalp", head: "Cranial", neck: "Cervical (Neck)",
  trunk: "Truncal", chest: "Chest", back: "Back", groin: "Inguinal (Groin)", thighs: "Thigh", whole_body: "Generalized",
};
export const areaHeading = (key: string, label: string) => `${CLINICAL_AREA[key] ?? label} Hyperhidrosis Options`;

/** The book shows at most this many area pages, most logged first. */
export const MAX_GUIDE_AREAS = 5;
/** Names for one part of the body: logged together they share a single page named after what was logged. */
const AREA_CLUSTERS = [
  new Set(["face", "face_scalp", "scalp", "head"]),
  new Set(["palms", "hands", "fingers"]),
  new Set(["feet_soles", "toes"]),
];
/** The guide a merged page uses when its family has one that covers the logged names. */
const CLUSTER_GUIDE = ["face_scalp", "palms", "feet_soles"];
const CLUSTER_ANCHORS = [["face", "face_scalp"], ["palms"], ["feet_soles"]];
/** Trunk covers later torso parts, but must not replace an earlier Chest or Back. */
const TRUNK_PARTS = new Set(["chest", "back", "upper_back", "lower_back", "abdomen", "stomach", "belly", "groin"]);
/** members are the names the page is about; minor are rarely logged names it covers without naming them. */
export interface GuidePage<T> { lead: T; members: T[]; minor: T[] }
/** An area counts for the book when it was logged in at least this many episodes, or this share of them. */
export const MAIN_AREA_COUNT = 5;
export const MAIN_AREA_SHARE = 0.1;
/** A rarely logged area is not named, advised on or given a page. Areas passed without counts all count. */
const isMainArea = (a: { count?: number; share?: number }) =>
  a.count == null || a.count >= MAIN_AREA_COUNT || (a.share != null && a.share >= MAIN_AREA_SHARE);
/**
 * At most five distinct pages in this user's Analytics order. Names from one family (face/scalp/head,
 * palms/hands/fingers, feet/toes) join the family's first-ranked page instead of opening another;
 * torso parts logged after Trunk join the Trunk page. Never pads with areas that are already covered,
 * and a rarely logged area neither opens a page nor adds its name to one (the most logged area always has a page).
 */
export function pickGuidePages<T extends { key: string; count?: number; share?: number }>(areas: T[]): GuidePage<T>[] {
  const pages: GuidePage<T>[] = [];
  for (const area of areas) {
    const main = isMainArea(area);
    const cluster = AREA_CLUSTERS.find(c => c.has(area.key));
    const home = pages.find(p => p.members.some(m => m.key === area.key)
      || (cluster && cluster.has(p.lead.key))
      || (p.lead.key === "trunk" && TRUNK_PARTS.has(area.key)));
    if (home) {
      if (!home.members.some(m => m.key === area.key) && !home.minor.some(m => m.key === area.key)) (main ? home.members : home.minor).push(area);
      continue;
    }
    if (pages.length < MAX_GUIDE_AREAS && (main || !pages.length)) pages.push({ lead: area, members: [area], minor: [] });
  }
  return pages;
}
const capitalised = (s: string) => s.replace(/(^|\s)[a-z]/g, c => c.toUpperCase());
/** A page is named only after what was logged often enough to count: "Face" alone stays "Face"; Face and Scalp become "Face & Scalp". */
export function pageTitle(page: GuidePage<{ key: string; label: string }>): string {
  const family = AREA_CLUSTERS.some(c => c.has(page.lead.key));
  if (!family || page.members.length === 1) return page.lead.label;
  // "Hands" already takes in the palms and fingers, so a later Palms or Fingers adds nothing to the name.
  const hands = page.members.some(m => m.key === "hands");
  const named = page.members.filter(m => m === page.lead || !(hands && (m.key === "palms" || m.key === "fingers")));
  const names = Array.from(new Set(named.flatMap(m => m.label.split(/\s*(?:&|,|\band\b)\s*/i)).filter(Boolean).map(capitalised)));
  return names.length > 1 ? `${names.slice(0, -1).join(", ")} & ${names[names.length - 1]}` : names[0];
}
/** Which built-in guide a page uses: a merged family page takes the family guide when its main area was logged. */
function guideKeyFor(page: GuidePage<{ key: string }>): string {
  const i = AREA_CLUSTERS.findIndex(c => c.has(page.lead.key));
  if (i < 0 || page.members.length === 1) return page.lead.key;
  return page.members.some(m => CLUSTER_ANCHORS[i].includes(m.key)) ? CLUSTER_GUIDE[i] : page.lead.key;
}
/** Body regions for the doctor's report: the same overlapping names the book treats as one. */
const REGIONS: { name: string; keys: Set<string> }[] = [
  { name: "Craniofacial", keys: AREA_CLUSTERS[0] },
  { name: "Palmar (hands)", keys: AREA_CLUSTERS[1] },
  { name: "Plantar (feet)", keys: AREA_CLUSTERS[2] },
  { name: "Truncal", keys: new Set(["trunk", ...TRUNK_PARTS]) },
];
/** Groups overlapping logged names under one region, in Analytics order; every area keeps its own logged count. */
export function groupAreasByRegion<T extends { key: string; label: string }>(areas: T[]): { region: string; areas: T[] }[] {
  const groups: { region: string; areas: T[] }[] = [];
  for (const area of areas) {
    const region = REGIONS.find(r => r.keys.has(area.key))?.name ?? CLINICAL_AREA[area.key] ?? area.label;
    const group = groups.find(g => g.region === region);
    if (group) group.areas.push(area); else groups.push({ region, areas: [area] });
  }
  return groups;
}
const listNames = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}` : xs[0] ?? "");

export const TELL_YOUR_DERMATOLOGIST = [
  "If you are pregnant, breastfeeding or trying to conceive.",
  "Any heart rhythm problem, pacemaker or metal implant (this matters for iontophoresis).",
  "Glaucoma, trouble passing urine, constipation or an enlarged prostate (this matters for tablets).",
  "Every medicine and supplement you take.",
  "Hot climate or heavy outdoor work (some tablets reduce the body's cooling and can make heat harder to handle).",
  "Anything you have already tried, and how it went.",
];

export const GUIDE_SOURCES =
  "Based on stepwise guidance from the American Academy of Family Physicians and the Merck Manual. Licensing, availability and cost differ by country.";

/** The four HDSS grades in the scale's own words; 3 and 4 count as severe. */
export const HDSS_REMARK: Record<number, string> = {
  1: "Your typical severity is HDSS 1: your sweating is never noticeable and never interferes with your daily activities. This is mild. Self-care is usually enough, and these are options to know about in case it gets worse.",
  2: "Your typical severity is HDSS 2: your sweating is tolerable but sometimes interferes with your daily activities. This is mild to moderate. Self-care and a standard antiperspirant are usually the first steps.",
  3: "Your typical severity is HDSS 3: your sweating is barely tolerable and frequently interferes with your daily activities. This is severe, and a dermatologist visit is worth booking.",
  4: "Your typical severity is HDSS 4: your sweating is intolerable and always interferes with your daily activities. This is severe, and a dermatologist visit is worth booking soon.",
};

export interface Guide {
  /** cause_first only changes the order of the conversation; the patient's own areas are always kept. */
  mode: "options" | "cause_first";
  /** HDSS statement, present for every patient whatever the pattern reading says. */
  severity: string;
  /** Extra note when the logs are worth checking for an underlying cause. */
  cause: string | null;
  /** severity + cause as one paragraph (doctor's report). */
  tier: string;
  /** Up to five distinct areas from this patient's Analytics ranking; overlapping names never pad the count. */
  areas: AreaGuide[];
  /** The underlying-cause page, when the logs call for one. */
  review: AreaGuide | null;
  reviewPoints: string[];
}
export interface GuideInput {
  areas: { key: string; label: string; count?: number; share?: number }[];
  grade: number | null;
  lean: string;
  /** Logged triggers that can point to a cause (medicines, hormones, illness). */
  linked?: { label: string }[];
  /** The area keys of every flare-up, so a merged page counts each episode once. */
  episodeAreas?: string[][];
  /** Plain sentences describing what in the logs is worth checking. */
  review?: string[];
}
export function buildGuide(args: GuideInput): Guide {
  const { areas, grade, lean, linked = [], review = [], episodeAreas } = args;
  const logged = pickGuidePages(areas).map(page => {
    const title = pageTitle(page), guideKey = guideKeyFor(page), keys = new Set(page.members.map(m => m.key));
    // Episodes overlap, so a merged page counts each one once instead of adding its areas together.
    const count = episodeAreas ? episodeAreas.filter(e => e.some(k => keys.has(k))).length : page.lead.count;
    return {
      ...(AREA_GUIDES[guideKey] ?? otherArea(title)), title, key: page.lead.key, count, heading: areaHeading(guideKey, title),
      subzones: page.members.map(m => m.label), share: episodeAreas?.length && count != null ? count / episodeAreas.length : undefined,
    };
  });
  const g = grade ? Math.max(1, Math.min(4, Math.round(grade))) : 0;
  const severity = g ? HDSS_REMARK[g] : "Rate the severity of your episodes when you log them and your HDSS grade will appear here.";
  // The Care Guide is a clinical brief: it names the triggers, and leaves the counts to Analytics.
  const names = listNames(linked.map(l => l.label));
  // A logged medicine, hormone or illness trigger is always worth a doctor's attention, even when the area pattern looks primary.
  const checkCause = lean === "check_cause";
  const worthAsking = checkCause || (lean !== "too_early" && (linked.length > 0 || (lean === "mixed" && review.length > 0)));
  const cause = checkCause
    ? "Your logs also have details worth checking for an underlying cause. A doctor will usually look into that first, alongside care for the areas you logged."
    : !worthAsking ? null
    : names ? `You also logged ${names} as ${linked.length > 1 ? "triggers" : "a trigger"}, which is worth mentioning to a doctor.`
    : "One detail in your logs is also worth mentioning to a doctor.";
  return {
    mode: checkCause ? "cause_first" : "options", severity, cause, tier: cause ? `${severity} ${cause}` : severity,
    areas: logged, review: worthAsking ? CAUSE_REVIEW : null, reviewPoints: worthAsking ? review : [],
  };
}
