import { describe, expect, it } from "bun:test";
import { buildInsightsViewModel } from "./insightsAnalytics";
import { buildBuckets } from "./analyticsSeries";
import { buildReportContent } from "./clinicalReportPdf";

const now = new Date(2026, 11, 11, 12);
const dry = (id: string, day: number, hour: number) => ({ id, is_dry_day: true, severity: 1, date: new Date(2026, 11, day, hour).toISOString(), datetime: new Date(2026, 11, day, hour), body_areas: [], triggers: [] });
const flare = (id: string, day: number) => ({ id, is_dry_day: false, severity: 3, date: new Date(2026, 11, day, 9).toISOString(), datetime: new Date(2026, 11, day, 9), body_areas: ["palms"], triggers: ["Stress"] });
// History lists four dry-day records: two of them on the same date.
const history = [dry("a", 9, 8), dry("b", 9, 20), dry("c", 8, 10), dry("d", 5, 10), flare("e", 7), flare("f", 6)];

describe("dry days match History everywhere", () => {
  it("counts every dry-day record History lists, including two on one date", () => {
    const vm = buildInsightsViewModel(history, {}, now);
    expect(vm.dry.total).toBe(4);
    expect(vm.dry.days).toBe(3);
    expect(vm.n).toBe(2);
  });

  it("drops by one when a duplicate dry-day record is deleted from History", () => {
    const vm = buildInsightsViewModel(history.filter(r => r.id !== "b"), {}, now);
    expect(vm.dry.total).toBe(3);
  });

  it("keeps report period boundaries inclusive at the start and exclusive at the end", () => {
    const rows = [dry("first-start", 4, 0), dry("first-end", 10, 23), dry("second-start", 11, 0), dry("second-end", 11, 23)];
    const report = buildReportContent({ rows, patient: { name: "Test" }, now });
    expect(report.dryCount).toBe(4);
    expect(Number(report.timeRows[0][3])).toBe(2);
    expect(Number(report.timeRows[1][3])).toBe(2);
  });

  it("gives Analytics charts and the doctor's report the same total", () => {
    const chart = buildBuckets(history, "days", now).reduce((sum, b) => sum + b.dry, 0);
    const report = buildReportContent({ rows: history, patient: { name: "Test" }, now });
    const reportTable = report.timeRows.reduce((sum, r) => sum + Number(r[3]), 0);
    expect(chart).toBe(4);
    expect(report.dryCount).toBe(4);
    expect(reportTable).toBe(4);
    expect(report.flareCount).toBe(2);
  });
});
