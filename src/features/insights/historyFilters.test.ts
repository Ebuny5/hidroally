import { describe, expect, it } from "bun:test";
import { matchesHistoryFilters } from "./historyFilters";
import type { ProcessedEpisode } from "@/types";

const dry = { id: "dry-record", is_dry_day: true, severityLevel: 1, bodyAreas: [], triggers: [] } as unknown as ProcessedEpisode;

describe("dry day history visibility", () => {
  it("includes dry days with no areas, triggers or notes in unfiltered history", () => {
    expect(matchesHistoryFilters(dry, "", "all")).toBe(true);
  });
  it("finds dry entries by their dry day classification", () => {
    expect(matchesHistoryFilters(dry, "dry day", "all")).toBe(true);
  });
  it("finds the saved environmental context", () => {
    expect(matchesHistoryFilters({ ...dry, notes: "Factors: Low Stress | Context: Harmattan indoors" }, "harmattan", "all")).toBe(true);
  });
  it("does not classify dry days as mild sweating", () => {
    expect(matchesHistoryFilters(dry, "", "1")).toBe(false);
  });
  it("selects only dry entries in the dry day filter", () => {
    expect(matchesHistoryFilters(dry, "", "dry")).toBe(true);
    expect(matchesHistoryFilters({ ...dry, is_dry_day: false }, "", "dry")).toBe(false);
  });
});