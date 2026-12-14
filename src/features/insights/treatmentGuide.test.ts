import { describe, expect, it } from "bun:test";
import { buildInsightsViewModel, canonArea } from "./insightsAnalytics";
import { buildGuide, pickGuidePages, AREA_GUIDES } from "./treatmentGuide";
import { timeGrid, timeHighlights } from "./analyticsSeries";

/** 25 episodes at HDSS 3: face 19, trunk 12, chest 10, back 7; blood pressure medication in 9. */
const medicationHistory = () => Array.from({ length: 25 }, (_, i) => ({
  id: `e-${i}`, datetime: new Date(2026, 6, 1 + i, 9).toISOString(), severity: 3, is_dry_day: false,
  body_areas: [i < 19 ? "Face" : null, i < 12 ? "Trunk / Full Torso" : null, i >= 15 ? "Chest" : null, i >= 18 ? "Back" : null].filter(Boolean),
  triggers: [i < 15 ? "Hot Temperature" : "Stress", i < 9 ? "Blood Pressure Medication" : null, i >= 20 ? "New Medication" : null].filter(Boolean),
}));
const guideFor = (rows: any[]) => {
  const vm = buildInsightsViewModel(rows, {}, new Date(2026, 11, 12));
  return { vm, guide: buildGuide({ areas: vm.areas, grade: vm.typical, lean: vm.pattern.lean, linked: vm.pattern.linked, review: vm.pattern.review, episodeAreas: vm.areaSets }) };
};

describe("treatment guide follows each patient's own logs", () => {
  it("keeps the logged areas, most logged first, when the logs are worth checking for a cause", () => {
    const { vm, guide } = guideFor(medicationHistory());
    expect(vm.pattern.lean).toBe("check_cause");
    // Chest and back are part of the trunk, which this patient also logged, so they get no page of their own.
    expect(JSON.stringify(guide.areas.map(a => a.title))).toBe(JSON.stringify(["Face", "Trunk"]));
    expect(guide.areas.every(a => a.options.length >= 3)).toBe(true);
    expect(guide.review?.title).toBe("Checking for an underlying cause");
    expect(guide.reviewPoints[0]).toBe("You logged Blood Pressure Medication and New Medication as triggers.");
    expect(guide.reviewPoints.filter(x => /Medication/.test(x)).length).toBe(1);
  });

  it("states the HDSS grade for a patient with a possible cause, and adds the cause to it", () => {
    const { guide } = guideFor(medicationHistory());
    expect(guide.severity.startsWith("Your typical severity is HDSS 3")).toBe(true);
    expect(guide.severity.includes("severe")).toBe(true);
    expect(guide.cause).toBe("Your logs also have details worth checking for an underlying cause. A doctor will usually look into that first, alongside care for the areas you logged.");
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
    expect(guide.cause).toBe("You also logged Blood Pressure Medication as a trigger, which is worth mentioning to a doctor.");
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
    const guide = buildGuide({ areas: [{ key: "elbows", label: "Elbows", count: 5 }], grade: 2, lean: "unclear" });
    expect(guide.areas[0].title).toBe("Elbows");
    expect(guide.areas[0].options.length).toBe(3);
  });
});

describe("pattern reading reads the area pattern and the possible cause separately", () => {
  it("names the logged areas and the linked medicine together", () => {
    const { vm } = guideFor(medicationHistory());
    expect(vm.pattern.where.startsWith("Most logged: Face, Trunk and Chest.")).toBe(true);
    expect(vm.pattern.title).toBe("Possible secondary hyperhidrosis pattern, worth checking for an underlying cause");
    expect(vm.pattern.body).toBe("Because your logs were linked to Medications, this points to a secondary hyperhidrosis pattern rather than a primary one. Discuss this when you see your dermatologist.");
    expect(JSON.stringify(vm.pattern.linked.map(l => [l.label, l.count]))).toBe(JSON.stringify([["Blood Pressure Medication", 9], ["New Medication", 5]]));
  });
});

describe("pattern reading wording follows the cause, not the body map", () => {
  const rows = (areas: string[], triggers: string[]) => Array.from({ length: 10 }, (_, i) => ({ id: `r-${i}`, datetime: new Date(2026, 9, 1 + i, 14).toISOString(), severity: 3, body_areas: areas, triggers }));
  it("reads focal sweating linked to medicines and hormones as a possible secondary pattern", () => {
    const { vm } = guideFor(rows(["Palms"], ["Insulin / Diabetes Medication", "Hormonal / Menopause"]));
    expect(vm.pattern.lean).toBe("check_cause");
    expect(vm.pattern.title).toBe("Possible secondary hyperhidrosis pattern, worth checking for an underlying cause");
    expect(vm.pattern.body).toBe("Because your logs were linked to Hormonal Changes and Medications, this points to a secondary hyperhidrosis pattern rather than a primary one. Discuss this when you see your dermatologist.");
  });
  it("words the primary reading in standard English", () => {
    const { vm } = guideFor(rows(["Palms", "Feet"], ["Stress"]));
    expect(vm.pattern.title).toBe("Resembles primary focal hyperhidrosis (excessive sweating in specific spots, without an underlying medical condition)");
    expect(vm.pattern.body).toBe("Your logs fit the usual primary pattern. Discuss this when you see your dermatologist.");
  });
  it("titles each book page with the clinical name of the logged area", () => {
    const { guide } = guideFor(medicationHistory());
    expect(guide.areas.map(a => a.heading).join(" | ")).toBe("Facial Hyperhidrosis Options | Truncal Hyperhidrosis Options");
    expect(buildGuide({ areas: [{ key: "palms", label: "Palms" }, { key: "elbows", label: "Elbows" }], grade: 2, lean: "unclear" }).areas.map(a => a.heading).join(" | ")).toBe("Palmar Hyperhidrosis Options | Elbows Hyperhidrosis Options");
  });
});

describe("the Care Guide is a clinical brief, not Analytics", () => {
  it("writes no episode counts or percentages in the reading, the remark's cause note or the cause page", () => {
    const { vm, guide } = guideFor(medicationHistory());
    [vm.pattern.where, vm.pattern.body, guide.cause ?? "", ...guide.reviewPoints].forEach(text => expect(/\d/.test(text)).toBe(false));
  });
});

describe("treatment book area pages", () => {
  const keys = (list: string[]) => pickGuidePages(list.map(key => ({ key }))).map(p => p.lead.key).join(",");
  it("shows only the five most-logged areas, highest first", () => {
    expect(keys(["face", "palms", "underarms", "feet_soles", "neck", "thighs", "elbows"])).toBe("face,palms,underarms,feet_soles,neck");
  });
  it("gives no separate page to an area a broader logged area covers, and keeps whole body", () => {
    expect(keys(["face", "trunk", "chest", "back", "whole_body"])).toBe("face,trunk,whole_body");
  });
  it("lets the covered areas free up room for the next most-logged ones", () => {
    expect(keys(["trunk", "chest", "back", "face", "palms", "underarms", "neck", "thighs"])).toBe("trunk,face,palms,underarms,neck");
  });
  it("never promotes a lower-ranked broader area over the most-logged area", () => {
    expect(keys(["chest", "trunk", "back"])).toBe("chest,trunk");
    expect(keys(["face", "scalp", "face_scalp", "head"])).toBe("face");
    expect(keys(["palms", "hands", "fingers", "feet_soles", "toes"])).toBe("palms,feet_soles");
  });
  it("keeps Face first for a history with 19 Face records and two Head records", () => {
    const rows = medicationHistory().map((row, i) => ({ ...row, body_areas: [...row.body_areas, ...(i < 2 ? ["head"] : []), ...(i < 3 ? ["face_scalp", "scalp"] : [])] }));
    const { vm, guide } = guideFor(rows);
    expect(vm.areas[0].key).toBe("face");
    expect(guide.areas[0].key).toBe("face");
    // Scalp (3 episodes) shares the Face page and its name; Head (2) is too rare to be named and opens no page.
    expect(guide.areas[0].title).toBe("Face & Scalp");
    expect(guide.areas[0].count).toBe(19);
    expect(guide.areas.map(a => a.key).join(",")).toBe("face,trunk");
  });
  it("never invents an unlogged area and preserves the incoming ranking", () => {
    const input = ["face", "neck", "palms", "head", "underarms", "trunk"];
    expect(keys(input)).toBe("face,neck,palms,underarms,trunk");
  });
  it("keeps only Face, Trunk and Whole body without padding to five", () => {
    expect(keys(["face", "trunk", "chest", "back", "whole_body", "face_scalp", "scalp", "head"])).toBe("face,trunk,whole_body");
  });
  it("uses whichever craniofacial name ranks first in this user's Analytics", () => {
    for (const first of ["face", "face_scalp", "scalp", "head"]) {
      expect(keys([first, "face", "face_scalp", "scalp", "head", "neck"])).toBe(`${first},neck`);
    }
  });
  it("uses the first-ranked hand and foot names without adding covered pages", () => {
    expect(keys(["hands", "palms", "fingers", "toes", "feet_soles"])).toBe("hands,toes");
    expect(keys(["fingers", "hands", "palms", "feet_soles", "toes"])).toBe("fingers,feet_soles");
  });
  it("does not merge independent torso parts when Trunk was not yet selected", () => {
    expect(keys(["back", "chest", "trunk", "abdomen"])).toBe("back,chest,trunk");
  });
  it("keeps empty and single-cluster histories short", () => {
    expect(keys([])).toBe("");
    expect(keys(["scalp", "head", "face_scalp"])).toBe("scalp");
  });
  it("recomputes from each individual's logs, without changing Analytics or retaining another user's pages", () => {
    const firstRows = medicationHistory().map((row, i) => ({ ...row, body_areas: [...row.body_areas, ...(i < 4 ? ["Entire body"] : []), ...(i < 3 ? ["Face & scalp", "Scalp"] : []), ...(i < 2 ? ["Head"] : [])] }));
    const { vm: firstVM, guide: firstGuide } = guideFor(firstRows);
    expect(firstGuide.areas.map(a => a.key).join(",")).toBe("face,trunk,whole_body");
    expect(firstVM.areas.map(a => a.key).join(",")).toBe("face,trunk,chest,back,whole_body,face_scalp,scalp,head");
    const secondRows = Array.from({ length: 10 }, (_, i) => ({ id: `other-${i}`, datetime: new Date(2026, 10, i + 1, 9).toISOString(), severity: 2, body_areas: ["Hands", ...(i < 8 ? ["Palms"] : []), ...(i < 6 ? ["Fingers"] : []), ...(i < 4 ? ["Toes"] : []), ...(i < 2 ? ["Feet"] : [])], triggers: ["Stress"] }));
    const { guide: secondGuide } = guideFor(secondRows);
    expect(secondGuide.areas.map(a => a.key).join(",")).toBe("hands,toes");
    expect(secondGuide.severity.includes("HDSS 2")).toBe(true);
    expect(firstGuide.areas.map(a => a.key).join(",")).toBe("face,trunk,whole_body");
    expect(guideFor([]).guide.areas.length).toBe(0);
  });
  it("recognizes the displayed Face & scalp and Feet & soles spellings as their existing areas", () => {
    expect(canonArea("Face & scalp")?.key).toBe("face_scalp");
    expect(canonArea("Feet & soles")?.key).toBe("feet_soles");
    const rows = [{ id: "spelling", severity: 2, body_areas: ["Face & scalp", "Face and scalp", "Feet & soles", "Feet and soles"] }];
    expect(guideFor(rows).vm.areas.map(a => `${a.key}:${a.count}`).join(",")).toBe("face_scalp:1,feet_soles:1");
  });
  it("keeps chest and back as their own pages when the trunk was never logged", () => {
    expect(keys(["chest", "back"])).toBe("chest,back");
  });
});

describe("related areas share one page named after what was logged", () => {
  const area = (key: string, label: string) => ({ key, label });
  const titles = (areas: { key: string; label: string }[]) => buildGuide({ areas, grade: 3, lean: "primary_like" }).areas.map(a => a.title).join(" | ");
  it("keeps a single logged area under its own name", () => {
    expect(titles([area("face", "Face")])).toBe("Face");
    expect(titles([area("scalp", "Scalp")])).toBe("Scalp");
    expect(titles([area("palms", "Palms")])).toBe("Palms");
    expect(titles([area("feet_soles", "Feet & soles")])).toBe("Feet & soles");
  });
  it("merges a family only when more than one of its names was logged", () => {
    expect(titles([area("face", "Face"), area("scalp", "Scalp")])).toBe("Face & Scalp");
    expect(titles([area("face", "Face"), area("face_scalp", "Face & scalp")])).toBe("Face & Scalp");
    expect(titles([area("palms", "Palms"), area("fingers", "Fingers")])).toBe("Palms & Fingers");
    expect(titles([area("palms", "Palms"), area("fingers", "Fingers"), area("hands", "Hands")])).toBe("Palms & Hands");
    expect(titles([area("feet_soles", "Feet & soles"), area("toes", "Toes")])).toBe("Feet, Soles & Toes");
  });
  it("lists every logged name the page covers and nothing that was not logged", () => {
    const guide = buildGuide({ areas: [area("face", "Face"), area("palms", "Palms"), area("trunk", "Trunk"), area("hands", "Hands"), area("chest", "Chest")], grade: 3, lean: "primary_like" });
    expect(JSON.stringify(guide.areas.map(a => a.subzones))).toBe(JSON.stringify([["Face"], ["Palms", "Hands"], ["Trunk", "Chest"]]));
    expect(guide.areas.map(a => a.heading).join(" | ")).toBe("Facial Hyperhidrosis Options | Palmar Hyperhidrosis Options | Truncal Hyperhidrosis Options");
  });
  it("leaves a rarely logged name out of the title, the page list and the page's figure", () => {
    // The owner's own Analytics: 64 episodes, where Scalp, Hands, Toes and Back were each logged in fewer than 5.
    const total = 64;
    const logged = (key: string, label: string, count: number) => ({ key, label, count, share: count / total });
    const areas = [logged("face", "Face", 45), logged("palms", "Palms", 45), logged("feet_soles", "Feet & soles", 34), logged("chest", "Chest", 11),
      logged("fingers", "Fingers", 9), logged("hands", "Hands", 4), logged("toes", "Toes", 4), logged("face_scalp", "Face & scalp", 2), logged("back", "Back", 2)];
    const guide = buildGuide({ areas, grade: 3, lean: "primary_like" });
    expect(guide.areas.map(a => a.title).join(" | ")).toBe("Face | Palms & Fingers | Feet & soles | Chest");
    expect(JSON.stringify(guide.areas.map(a => a.subzones))).toBe(JSON.stringify([["Face"], ["Palms", "Fingers"], ["Feet & soles"], ["Chest"]]));
    expect(guide.areas[0].heading).toBe("Facial Hyperhidrosis Options");
  });
  it("names a second area logged in 5 episodes or in a tenth of them, and not one below both", () => {
    const logged = (key: string, label: string, count: number, total: number) => ({ key, label, count, share: count / total });
    expect(titles([logged("face", "Face", 60, 100), logged("scalp", "Scalp", 5, 100)])).toBe("Face & Scalp");
    expect(titles([logged("face", "Face", 60, 100), logged("scalp", "Scalp", 4, 100)])).toBe("Face");
    expect(titles([logged("face", "Face", 9, 10), logged("scalp", "Scalp", 1, 10)])).toBe("Face & Scalp");
    // The most logged area always has a page, however few episodes there are.
    expect(titles([logged("neck", "Neck", 2, 40)])).toBe("Neck");
  });
  it("counts only the named areas on a page, so its figure matches Analytics", () => {
    // 20 episodes: Face in 12, Scalp alone in 1 more. Scalp is too rare to name, so the page stays at Face's 12.
    const rows = Array.from({ length: 20 }, (_, i) => ({ id: `r-${i}`, datetime: new Date(2026, 9, 1 + i, 14).toISOString(), severity: 2, body_areas: [i < 12 ? "Face" : i === 12 ? "Scalp" : "Palms"], triggers: ["Stress"] }));
    const page = guideFor(rows).guide.areas[0];
    expect(page.title).toBe("Face");
    expect(page.count).toBe(12);
    expect(page.share).toBe(0.6);
  });
  it("counts an episode once on a merged page instead of adding its areas together", () => {
    // 10 episodes: palms in 6, fingers in 5, with 3 episodes logging both.
    const rows = Array.from({ length: 10 }, (_, i) => ({ id: `u-${i}`, datetime: new Date(2026, 9, 1 + i, 14).toISOString(), severity: 2, body_areas: [i < 6 ? "Palms" : null, i >= 3 && i < 8 ? "Fingers" : null, i >= 8 ? "Face" : null].filter(Boolean), triggers: ["Stress"] }));
    const page = guideFor(rows).guide.areas[0];
    expect(page.title).toBe("Palms & Fingers");
    expect(page.count).toBe(8);
    expect(page.share).toBe(0.8);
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
