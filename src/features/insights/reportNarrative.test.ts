import { describe, expect, it } from "bun:test";
import { acceptNarrative, narrativeRequest } from "./reportNarrative";
import { buildReportContent } from "./clinicalReportPdf";
import { groupAreasByRegion } from "./treatmentGuide";

const facts = [
  "Report period: 24 Apr 2026 to 9 Dec 2026.",
  "63 flare-up episodes and 6 dry-day records were logged.",
  "Severity: Typically HDSS 3 (ranged 2 to 4).",
  "Time of day: 41% of timed episodes fell in the afternoon.",
  "Area Palms: 45 of 63 episodes (71%).",
];
const tips = ["Hot Temperature: Wear loose, breathable fabrics and keep a cool drink nearby.", "Palms: Keep a small absorbent cloth to hand during the afternoon."];
const questions = ["Which option suits my palms given how often they are affected?", "How should I manage sweating that is worse in the afternoon?"];
const good = "The patient logged 63 flare-up episodes and 6 dry-day records between 24 Apr 2026 and 9 Dec 2026, typically at HDSS 3. The palms were involved in 45 of 63 episodes (71%).";

describe("AI wording in the doctor's report never supplies the numbers", () => {
  it("keeps a narrative that uses only the report's own figures", () => {
    expect(acceptNarrative({ narrative: good, selfCare: tips, doctorQuestions: questions }, facts)?.narrative).toBe(good);
  });

  it("drops a narrative containing a figure the app did not calculate, and keeps the safe tips", () => {
    const out = acceptNarrative({ narrative: good.replace("63 flare-up", "65 flare-up"), selfCare: tips, doctorQuestions: questions }, facts);
    expect(out?.narrative).toBe(null);
    expect(out?.selfCare.length).toBe(2);
  });

  it("drops a narrative that classifies the sweating as primary or secondary", () => {
    const out = acceptNarrative({ narrative: `${good} This resembles primary focal hyperhidrosis.`, selfCare: tips, doctorQuestions: questions }, facts);
    expect(out?.narrative).toBe(null);
  });

  it("drops a tip that gives a dose or tells the patient to change a medicine", () => {
    const out = acceptNarrative({ narrative: good, selfCare: [...tips, "Palms: Apply aluminium chloride 20% every night.", "Medication: Stop taking your tablets for a week."], doctorQuestions: questions }, facts);
    expect(JSON.stringify(out?.selfCare)).toBe(JSON.stringify(tips));
  });

  it("falls back to the built-in report when nothing usable comes back", () => {
    expect(acceptNarrative({ narrative: "ok", selfCare: [], doctorQuestions: [] }, facts)).toBe(null);
    expect(acceptNarrative(null, facts)).toBe(null);
  });

  it("sends the calculated facts without the patient's name", () => {
    const now = new Date(2026, 11, 11, 12);
    const rows = [5, 6, 7].map(day => ({ id: String(day), is_dry_day: false, severity: 3, date: new Date(2026, 11, day, 9).toISOString(), datetime: new Date(2026, 11, day, 9), body_areas: ["palms"], triggers: ["Stress"] }));
    const request = narrativeRequest(buildReportContent({ rows, patient: { name: "Adaeze Okafor" }, now }));
    expect(request.facts.join(" ").includes("Adaeze")).toBe(false);
    expect(request.facts.some(f => f.includes("3 flare-up episodes and 0 dry-day records"))).toBe(true);
  });
});

describe("doctor's report groups overlapping logged areas", () => {
  const area = (key: string, label: string, count: number) => ({ key, label, count, share: count / 63 });
  const ranked = [area("palms", "Palms", 45), area("face", "Face", 44), area("feet_soles", "Feet & soles", 34), area("chest", "Chest", 10),
    area("fingers", "Fingers", 9), area("hands", "Hands", 4), area("toes", "Toes", 4), area("back", "Back", 2), area("face_scalp", "Face & scalp", 2)];

  it("puts overlapping names under one region in Analytics order, keeping each logged count", () => {
    const groups = groupAreasByRegion(ranked).map(g => `${g.region}: ${g.areas.map(a => `${a.label} ${a.count}`).join(", ")}`);
    expect(groups.join(" | ")).toBe("Palmar (hands): Palms 45, Fingers 9, Hands 4 | Craniofacial: Face 44, Face & scalp 2 | Plantar (feet): Feet & soles 34, Toes 4 | Truncal: Chest 10, Back 2");
  });

  it("keeps an area that overlaps nothing as its own region", () => {
    const groups = groupAreasByRegion([area("underarms", "Underarms", 5), area("elbows", "Elbows", 2)]);
    expect(groups.map(g => g.region).join(",")).toBe("Axillary,Elbows");
  });
});
