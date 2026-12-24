import { describe, expect, it } from "bun:test";
import { buildInsightsViewModel } from "./insightsAnalytics";
import { buildGuide } from "./treatmentGuide";
import { acceptCareGuide, applyCareGuide, careGuideRequest, episodeKey, requestSignature, shouldRequestGuide, type CareGuideRequest } from "./careGuideAI";

/** 10 episodes at HDSS 3: palms in all, face in 7; Stress in all. */
const rows = (extra: Record<string, unknown> = {}) => Array.from({ length: 10 }, (_, i) => ({
  id: `c-${i}`, datetime: new Date(2026, 9, 1 + i, 14).toISOString(), severity: 3, notes: "private note", body_areas: i < 7 ? ["Palms", "Face"] : ["Palms"], triggers: ["Stress"], ...extra,
}));
const build = (data = rows(), country: string | null = "Uganda") => {
  const vm = buildInsightsViewModel(data, {}, new Date(2026, 11, 12));
  const guide = buildGuide({ areas: vm.areas, grade: vm.typical, lean: vm.pattern.lean, linked: vm.pattern.linked, review: vm.pattern.review, episodeAreas: vm.areaSets });
  return { vm, guide, req: careGuideRequest(vm, guide, country) as CareGuideRequest };
};
/** A reply that follows every rule for the request above. */
const reply = (req: CareGuideRequest) => ({
  patternReading: { classification: req.classification, confidence: req.confidence, summary: "Your logs resemble the usual primary pattern, with sweating that keeps returning to your Palms and Face. Discuss this when you see your dermatologist." },
  clinicalEvidenceBullets: ["Your sweating keeps returning to your Palms and Face rather than moving around your body.", "Stress goes with episodes at HDSS 3, a level that often gets in the way of daily tasks."],
  dailyCareCards: {
    primaryTriggerTitle: "Stress", whatHappens: "Stress switches on the nerves that drive sweating, and in hyperhidrosis the sweat glands answer far more strongly than the body needs.",
    preEmptiveSteps: ["Take five slow breaths before a tense moment.", "Keep a cool drink within reach during busy hours."],
    primaryAreaTitle: "Palms", dailyRoutine: ["Wash your palms with cool water and dry them well.", "Carry a small cotton cloth to dab your palms."],
    beforeItStrikes: ["Rinse your wrists in cool water before a meeting.", "Hold a cool bottle in your palms for a minute."],
  },
  playbookPages: req.pages.map(p => ({
    pageTitle: p.pageTitle, loggedSubzones: p.loggedSubzones, episodePercentage: p.episodePercentage,
    zoneOverview: `Your ${p.pageTitle.toLowerCase()} appears in ${p.episodePercentage}% of your logged episodes, so it is worth raising early.`,
    options: p.optionNames.map((name, i) => ({ stepNumber: i + 1, name, tailoredExplanation: `For your ${p.pageTitle.toLowerCase()}, ${name.toLowerCase()} is an option your dermatologist can walk you through.`, askYourDoctor: `Would ${name.toLowerCase()} suit my ${p.pageTitle.toLowerCase()}?` })),
  })),
});

describe("what leaves the app for AI wording", () => {
  it("sends the Analytics summary with the person's own country and no notes or single episodes", () => {
    const { req } = build();
    expect(req.userCountry).toBe("Uganda");
    expect(build(rows(), "Malawi").req.userCountry).toBe("Malawi");
    expect(build(rows(), null).req.userCountry).toBe(null);
    expect(JSON.stringify(req).includes("private note")).toBe(false);
    expect(JSON.stringify(req.pages.map(p => [p.pageTitle, p.loggedSubzones, p.episodePercentage]))).toBe(JSON.stringify([["Palms", ["Palms"], 100], ["Face", ["Face"], 70]]));
    expect(JSON.stringify(req.topTriggers)).toBe(JSON.stringify([{ name: "Stress", percentage: 100 }]));
    expect(JSON.stringify(req.topAreas)).toBe(JSON.stringify([{ name: "Palms", percentage: 100 }, { name: "Face", percentage: 70 }]));
  });
  it("asks for no AI wording before a pattern reading exists", () => {
    expect(build(rows().slice(0, 3)).req).toBe(null);
  });
  it("changes its fingerprint only when the Analytics change", () => {
    expect(requestSignature(build().req)).toBe(requestSignature(build().req));
    expect(requestSignature(build().req) === requestSignature(build(rows().slice(0, 9)).req)).toBe(false);
  });
});

describe("AI wording is kept only inside the app's own figures, reading, pages and options", () => {
  it("keeps a reply that follows every rule and lays it over the same pages and option names", () => {
    const { req, guide } = build();
    const ai = acceptCareGuide(reply(req), req)!;
    expect(Object.keys(ai.pages).join(",")).toBe("Palms,Face");
    const shown = applyCareGuide(guide, ai);
    expect(shown.areas.map(a => a.title).join(",")).toBe(guide.areas.map(a => a.title).join(","));
    expect(shown.areas[0].options.map(o => o.name).join("|")).toBe(guide.areas[0].options.map(o => o.name).join("|"));
    expect(shown.areas[0].intro.includes("100%")).toBe(true);
  });
  it("drops wording with a percentage, HDSS grade or episode count the app did not calculate", () => {
    const { req } = build();
    const bad = reply(req);
    bad.patternReading.summary = "Your palms are involved in 85% of episodes. Discuss this when you see your dermatologist.";
    bad.clinicalEvidenceBullets = ["Your typical severity is HDSS 4, which is the highest grade.", "You logged 42 episodes over the period."];
    const ai = acceptCareGuide(bad, req)!;
    expect(ai.summary).toBe(null);
    expect(ai.evidence).toBe(null);
  });
  it("keeps Analytics percentages and counts out of both descriptions while preserving treatment-page figures", () => {
    const { req, guide } = build();
    const kept = acceptCareGuide(reply(req), req)!;
    expect(kept.evidence!.length).toBe(2);
    const bad = reply(req);
    bad.clinicalEvidenceBullets = ["Your logs show Palms at 100% and Face at 70% of your episodes.", "Stress is recorded in 100 percent of your episodes.", "You have logged 10 total episodes during the tracking period.", "Your logs show two dry days alongside your episodes."];
    const ai = acceptCareGuide(bad, req)!;
    expect(ai.evidence).toBe(null);
    expect(ai.summary).toBe(reply(req).patternReading.summary);
    expect(applyCareGuide(guide, ai).areas[0].intro.includes("100%")).toBe(true);
  });
  it("rejects percentages and episode counts in the Pattern Reading, even when correct", () => {
    const { req } = build();
    for (const figure of ["100%", "100 percent", "one hundred per cent", "10 total episodes", "two dry days"]) {
      const bad = reply(req);
      bad.patternReading.summary = `Your logs resemble the usual primary pattern, with sweating on your Palms and Face (${figure}). Discuss this when you see your dermatologist.`;
      expect(acceptCareGuide(bad, req)!.summary).toBe(null);
    }
    const valid = reply(req);
    valid.patternReading.summary += " Your typical severity is HDSS 3, with episodes in the afternoon (12 PM to 5 PM).";
    expect(acceptCareGuide(valid, req)!.summary).toBe(valid.patternReading.summary);
  });
  it("drops a reading that brings up medicines the person never logged", () => {
    const { req } = build();
    const bad = reply(req);
    bad.patternReading.summary = "Your logs resemble the usual primary pattern, with sweating on your Palms and Face, frequently linked to medications. Discuss this when you see your dermatologist.";
    expect(acceptCareGuide(bad, req)!.summary).toBe(null);
  });
  it("drops a summary that reads the pattern differently from the app", () => {
    const { req } = build();
    const bad = reply(req);
    bad.patternReading.summary = "Your logs point to a secondary pattern, with sweating on your Palms and Face. Discuss this when you see your dermatologist.";
    expect(acceptCareGuide(bad, req)!.summary).toBe(null);
  });
  it("drops a reading that leaves out one of the top Analytics areas or names a part Analytics does not rank", () => {
    const { req } = build();
    const missing = reply(req);
    missing.patternReading.summary = "Your logs resemble the usual primary pattern, with sweating that keeps returning to your Palms. Discuss this when you see your dermatologist.";
    expect(acceptCareGuide(missing, req)!.summary).toBe(null);
    const invented = reply(req);
    invented.patternReading.summary = "Your logs resemble the usual primary pattern, with sweating on your Palms and your Face and scalp. Discuss this when you see your dermatologist.";
    invented.clinicalEvidenceBullets = ["Sweating on your toes keeps coming up in 100% of episodes.", "Stress was logged with 100% of your episodes."];
    const ai = acceptCareGuide(invented, req)!;
    expect(ai.summary).toBe(null);
    expect(ai.evidence).toBe(null);
  });
  it("keeps the built-in page when the AI names a body part the person never logged there", () => {
    const { req, guide } = build();
    const bad = reply(req);
    bad.playbookPages[1].zoneOverview = "Your face appears in 70% of your logged episodes, and the scalp and hairline often join in.";
    const ai = acceptCareGuide(bad, req)!;
    expect(Object.keys(ai.pages).join(",")).toBe("Palms");
    expect(applyCareGuide(guide, ai).areas[1].intro).toBe(guide.areas[1].intro);
  });
  it("keeps the built-in page when the AI adds, renames or drops an option", () => {
    const { req } = build();
    const renamed = reply(req); renamed.playbookPages[0].options[0].name = "Aluminium chloride lotion";
    const dropped = reply(req); dropped.playbookPages[0].options.pop();
    expect(Object.keys(acceptCareGuide(renamed, req)!.pages).join(",")).toBe("Face");
    expect(Object.keys(acceptCareGuide(dropped, req)!.pages).join(",")).toBe("Face");
  });
  it("drops a dose, a named medicine or an instruction to change a medicine", () => {
    const { req } = build();
    for (const text of ["Take 5 mg at night before bed to keep your palms dry all day.", "Ask for oxybutynin tablets, which many people find helpful for palms.", "Stop taking your medication for a week to see if the sweating settles."]) {
      const bad = reply(req); bad.playbookPages[0].options[1].tailoredExplanation = text;
      expect(Object.keys(acceptCareGuide(bad, req)!.pages).join(",")).toBe("Face");
    }
  });
  it("drops a page that repeats a sentence from an earlier page", () => {
    const { req } = build();
    const bad = reply(req);
    bad.playbookPages[1].options[0].askYourDoctor = bad.playbookPages[0].options[0].askYourDoctor;
    expect(Object.keys(acceptCareGuide(bad, req)!.pages).join(",")).toBe("Palms");
  });
  it("uses the built-in guide when the reply is empty or not an object", () => {
    const { req, guide } = build();
    expect(acceptCareGuide(null, req)).toBe(null);
    expect(acceptCareGuide({}, req)).toBe(null);
    expect(applyCareGuide(guide, null)).toBe(guide);
  });
});

describe("Care Guide wording is rewritten only when the logs change", () => {
  const logs = [
    { id: "a", created_at: "2026-12-01T10:00:00Z" },
    { id: "b", created_at: "2026-12-20T10:00:00Z" },
    { id: "c", created_at: "2026-12-10T10:00:00Z" },
  ];
  it("keeps the same key across refreshes, days and list order", () => {
    expect(episodeKey(logs)).toBe("3:b");
    expect(episodeKey([...logs].reverse())).toBe("3:b");
  });
  it("changes the key when an episode is logged", () => {
    expect(episodeKey([...logs, { id: "d", created_at: "2026-12-24T08:00:00Z" }])).toBe("4:d");
  });
  it("never asks Gemini again once wording is saved, and at most twice when a reply fails", () => {
    expect(shouldRequestGuide(null)).toBe(true);
    expect(shouldRequestGuide({ guide: { summary: "x" }, attempts: 1 })).toBe(false);
    expect(shouldRequestGuide({ guide: null, attempts: 1 })).toBe(true);
    expect(shouldRequestGuide({ guide: null, attempts: 2 })).toBe(false);
  });
});
