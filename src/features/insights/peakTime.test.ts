import { describe, expect, it } from "bun:test";
import { buildInsightsViewModel } from "./insightsAnalytics";

describe("overview peak time uses the clinical report view model", () => {
  it("shows Afternoon for a 63-episode history with 26 afternoon episodes and keeps all 6 dry records", () => {
    const hours = [...Array(26).fill(14), ...Array(13).fill(8), ...Array(12).fill(18), ...Array(12).fill(22)];
    const episodes = hours.map((hour, index) => ({
      id: `episode-${index}`, datetime: new Date(2026, 11, 12, hour).toISOString(),
      created_at: new Date(2026, 11, 12, 22).toISOString(), severity: 3, is_dry_day: false,
    }));
    const dry = Array.from({ length: 6 }, (_, index) => ({
      id: `dry-${index}`, datetime: new Date(2026, 11, 12, 8).toISOString(), is_dry_day: true,
    }));
    const vm = buildInsightsViewModel([...episodes, ...dry]);
    expect(vm.n).toBe(63);
    expect(vm.dry.total).toBe(6);
    expect(vm.peak?.short).toBe("Afternoon");
    expect(vm.peak?.label).toBe("Afternoon (12 PM to 5 PM)");
    expect(vm.peak?.count).toBe(26);
  });

  it("does not invent a peak time for an evenly distributed history", () => {
    const rows = [8, 14, 18, 22, 8, 14, 18, 22].map((hour, index) => ({
      id: `episode-${index}`, datetime: new Date(2026, 11, 12, hour).toISOString(), severity: 3,
    }));
    expect(buildInsightsViewModel(rows).peak).toBe(null);
  });
});