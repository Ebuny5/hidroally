import { describe, it, expect } from "bun:test";
import { buildSamplePreviewEpisodes, selectEpisodeRows } from "./samplePreviewData";

describe("read-only care previews", () => {
  it("never substitutes samples for an empty signed-in history", () => {
    expect(selectEpisodeRows([], true, true).length).toBe(0);
  });
  it("preserves real logged records even when preview is requested", () => {
    const records = [{ id: "real-episode", severityLevel: 4 }];
    expect(selectEpisodeRows(records, true, true)).toBe(records);
  });
  it("keeps normal signed-out pages empty until preview is requested", () => {
    expect(selectEpisodeRows([], false, false).length).toBe(0);
  });
  it("provides separate synthetic episodes and dry days for guest previews", () => {
    const records = buildSamplePreviewEpisodes(new Date(2026, 11, 9, 23));
    expect(records.length).toBe(28);
    expect(records.filter(record => record.is_dry_day).length).toBe(7);
    expect(records.filter(record => !record.is_dry_day).length).toBe(21);
  });
});