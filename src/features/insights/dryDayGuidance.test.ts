import { describe, expect, it } from "bun:test";
import { buildDryDayGuidance } from "./dryDayGuidance";
import { generateEpisodeInsights } from "./insightEngine";

describe("reported dry day context", () => {
  it("uses Harmattan, indoors and low stress without assuming treatment", () => {
    const result = buildDryDayGuidance("Its harmattan period and also I was indoor throughout", ["🧘 Low Stress / Restful Day"]);
    expect(result.analysis.includes("Harmattan")).toBe(true);
    expect(result.analysis.includes("staying indoors")).toBe(true);
    expect(result.analysis.includes("low stress")).toBe(true);
    expect(/antiperspirant|pore seals|lotion|treated zones/i.test(result.relief.join(" "))).toBe(false);
  });
  it("does not treat a medication denial in notes as reported use", () => {
    const result = buildDryDayGuidance("I did not use antiperspirant or oral medication");
    expect(/Reported Antiperspirant|Reported Treatment/.test(result.relief.join(" "))).toBe(false);
  });
  it("uses selected antiperspirant without telling users to change their regimen", () => {
    const result = buildDryDayGuidance("", ["🧴 Clinical Antiperspirant (Applied Last Night)"]);
    expect(result.relief.some(item => item.startsWith("Reported Antiperspirant:"))).toBe(true);
    expect(/apply.*tonight|2 to 3 night/i.test(result.relief.join(" "))).toBe(false);
  });
  it("does not infer physiological confirmation from repeated dry entries", () => {
    const result = generateEpisodeInsights({ severity: 1, bodyAreas: [], triggers: [], isDryDay: true,
      notes: "Harmattan and indoors", dryDayFactors: ["Low Stress / Restful Day"],
      episodesList: [9, 8, 7].map(day => ({ datetime: new Date(2026, 11, day), is_dry_day: true })) });
    expect(/confirm effective pore|stayed safely below/.test(result.clinicalAnalysis)).toBe(false);
    expect(result.immediateRelief.some(item => item.startsWith("Seasonal Context:"))).toBe(true);
  });
});