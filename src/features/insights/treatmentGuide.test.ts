import { describe, expect, it } from "bun:test";
import { buildInsightsViewModel } from "./insightsAnalytics";
import { buildGuide, AREA_GUIDES } from "./treatmentGuide";
import { timeGrid, timeHighlights } from "./analyticsSeries";

/** 25 episodes at HDSS 3: face 19, trunk 12, chest 10, back 7; blood pressure medication in 9. */
const medicationHistory = () => Array.from({ length: 25 }, (_, i) => ({
  id: `e-${i}`, datetime: new Date(2026, 6, 1 + i, 9).toISOString(), severity: 3, is_dry_day: false,
  body_areas: [i < 19 ? "Face" : null, i < 12 ? "Trunk / Full Torso" : null, i >= 15 ? "Chest" : null, i >= 18 ? "Back" : null].filter(Boolean),
  triggers: [i < 15 ? "Hot Temperature" : "Stress", i < 9 ? "Blood Pressure Medication" : null, i >= 20 ? "New Medication" : null].filter(Boolean),
}));
const guideFor = (rows: any[]) => {
  const vm = buildInsightsViewModel(rows, {}, new Date(2026, 11, 12));
  return { vm, guide: buildGuide({ areas: vm.areas, grade: vm.typical, lean: vm.pattern.lean, n: vm.n, linked: vm.pattern.linked, review: vm.pattern.review }) };
};

describe("treatment guide follows each patient's own logs", () => {
  it("keeps the logged areas, most logged first, when the logs are worth checking for a cause", () => {
    const { vm, guide } = guideFor(medicationHistory());
    expect(vm.pattern.lean).toBe("check_cause");
    expect(JSON.stringify(guide.areas.map(a => a.title))).toBe(JSON.stringify(["Face", "Trunk", "Chest", "Back"]));
    expect(JSON.stringify(guide.areas.map(a => a.count))).toBe(JSON.stringify([19, 12, 10, 7]));
    expect(guide.areas.every(a => a.options.length >= 3)).toBe(true);
    expect(guide.review?.title).toBe("Checking for an underlying cause");
    expect(guide.reviewPoints[0]).toBe("Blood Pressure Medication was selected in 9 of 25 episodes (36%).");
  });

  it("states the HDSS grade for a patient with a possible cause, and adds the cause to it", () => {
    const { guide } = guideFor(medicationHistory());
    expect(guide.severity.startsWith("Your typical severity is HDSS 3")).toBe(true);
    expect(guide.severity.includes("severe")).toBe(true);
    expect(guide.cause?.includes("Blood Pressure Medication in 9 of 25 episodes")).toBe(true);
    expect(guide.tier).toBe(`${guide.severity} ${guide.cause}`);
  });

  it("gives every HDSS grade its own remark and calls only 3 and 4 severe", () => {
    const remark = (grade: number) => buildGuide({ areas: [], grade, lean: "primary_like" }).severity;
    [1, 2, 3, 4].forEach(g => expect(remark(g).includes(`HDSS ${g}`)).toBe(true));
    expect(JSON.stringify([1, 2, 3, 4].map(g => /This is severe/.test(remark(g))))).toBe(JSON.stringify([false, false, true, true]));
    expect(buildGuide({ areas: [], grade: null, lean: "primary_like" }).severity.includes("HDSS")).toBe(true);
  });

  it("still raises a logged medicine when the area pattern looks primary", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ id: `m-${i}`, datetime: new Date(2026, 9, 1 + i, 14).toISOString(), severity: 2, body_areas: ["Palms"], triggers: i < 3 ? ["Stress", "Blood Pressure Medication"] : ["Stress"] }));
    const { vm, guide } = guideFor(rows);
    expect(vm.pattern.lean).toBe("primary_like");
    expect(guide.mode).toBe("options");
    expect(guide.cause?.includes("Blood Pressure Medication in 3 of 10 episodes")).toBe(true);
    expect(guide.review?.title).toBe("Checking for an underlying cause");
    expect(JSON.stringify(guide.areas.map(a => a.title))).toBe(JSON.stringify(["Palms"]));
  });

  it("adds no cause note or cause page when the logs fit the primary pattern", () => {
    const rows = Array.from({ length: 10 }, (_, i) => ({ id: `p-${i}`, datetime: new Date(2026, 9, 1 + i, 14).toISOString(), severity: 2, body_areas: ["Palms", "Feet"], triggers: ["Stress"] }));
    const { vm, guide } = guideFor(rows);
    expect(vm.pattern.lean).toBe("primary_like");
    expect(guide.cause).toBe(null);
    expect(guide.review).toBe(null);
    expect(JSON.stringify(guide.areas.map(a => a.title))).toBe(JSON.stringify(["Feet & soles", "Palms"]));
  });

  it("builds a full page for an area that has no guide of its own", () => {
    expect(AREA_GUIDES.elbows).toBe(undefined);
    const guide = buildGuide({ areas: [{ key: "elbows", label: "Elbows", count: 5 }], grade: 2, lean: "unclear", n: 5 });
    expect(guide.areas[0].title).toBe("Elbows");
    expect(guide.areas[0].options.length).toBe(3);
  });
});

describe("pattern reading reads the area pattern and the possible cause separately", () => {
  it("names the logged areas and the linked medicine together", () => {
    const { vm } = guideFor(medicationHistory());
    expect(vm.pattern.where.startsWith("Most logged: Face (19 of 25 episodes), Trunk (12) and Chest (10).")).toBe(true);
    expect(/underlying cause/i.test(vm.pattern.title)).toBe(true);
    expect(vm.pattern.body.includes("9 of 25 episodes (36%) were linked to Blood Pressure Medication")).toBe(true);
    expect(JSON.stringify(vm.pattern.linked.map(l => [l.label, l.count]))).toBe(JSON.stringify([["Blood Pressure Medication", 9], ["New Medication", 5]]));
  });
});

describe("when it happened highlights", () => {
  it("counts every timed episode by weekday and part of the day", () => {
    // 7 Dec 2026 is a Monday.
    const at = (day: number, hour: number, id: string) => ({ id, datetime: new Date(2026, 11, day, hour).toISOString(), severity: 2 });
    const rows = [
      ...Array.from({ length: 4 }, (_, i) => at(9, 8, `wed-${i}`)),
      ...Array.from({ length: 6 }, (_, i) => at(11, 22, `fri-${i}`)),
      at(7, 14, "mon"), { id: "dry", datetime: new Date(2026, 11, 8, 9).toISOString(), is_dry_day: true },
    ];
    const grid = timeGrid(rows), h = timeHighlights(grid);
    expect(grid.timed).toBe(11);
    expect(JSON.stringify(h.day)).toBe(JSON.stringify({ count: 6, names: ["Friday"] }));
    expect(JSON.stringify(h.part)).toBe(JSON.stringify({ count: 6, names: ["Night"] }));
    expect(JSON.stringify(h.slot)).toBe(JSON.stringify({ count: 6, names: ["Friday night"] }));
  });

  it("returns every tied day instead of picking one", () => {
    const at = (day: number, id: string) => ({ id, datetime: new Date(2026, 11, day, 9).toISOString(), severity: 2 });
    expect(JSON.stringify(timeHighlights(timeGrid([at(7, "a"), at(8, "b")])).day)).toBe(JSON.stringify({ count: 1, names: ["Monday", "Tuesday"] }));
  });
});
