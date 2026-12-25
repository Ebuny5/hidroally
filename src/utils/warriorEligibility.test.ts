import { describe, it, expect } from "bun:test";
import { checkWarriorEligibility, dailyLogLimitReached, dailyDryDayLimitReached } from "./warriorEligibility";

const flare = (date: string, extra: object = {}) => ({ date, created_at: date, is_dry_day: false, ...extra });
const days = (n: number, start = 1) => Array.from({ length: n }, (_, i) => flare(`2026-12-${String(start + i).padStart(2, "0")}T10:00:00`));

describe("report and badge unlock: 10 flare-ups across 2 weeks", () => {
  it("stays locked at 9 flare-ups even across two weeks", () => {
    const r = checkWarriorEligibility(days(9));
    expect(r.unlocked).toBe(false);
    expect(r.episodesNeeded).toBe(1);
  });
  it("unlocks at 10 flare-ups across two weeks", () => {
    expect(checkWarriorEligibility(days(10)).unlocked).toBe(true);
  });
  it("stays locked when 10 flare-ups all fall in one week", () => {
    const sameWeek = Array.from({ length: 10 }, (_, i) => flare(`2026-12-${String(7 + (i % 7)).padStart(2, "0")}T0${i}:00:00`));
    const r = checkWarriorEligibility(sameWeek);
    expect(r.totalEpisodes).toBe(10);
    expect(r.unlocked).toBe(false);
    expect(r.weeksNeeded).toBe(1);
  });
  it("does not count dry days", () => {
    const rows = [...days(9), { date: "2026-12-20T10:00:00", is_dry_day: true }];
    expect(checkWarriorEligibility(rows).unlocked).toBe(false);
  });
});

describe("one flare-up log a day", () => {
  const now = new Date("2026-12-24T15:00:00");
  it("allows the first flare-up of the day", () => {
    expect(dailyLogLimitReached([flare("2026-12-23T09:00:00")], now, now)).toBe(false);
  });
  it("blocks a second flare-up on the same day, for every user", () => {
    expect(dailyLogLimitReached([...days(12), flare("2026-12-24T08:00:00")], now, now)).toBe(true);
  });
  it("lets a dry day already logged today stand beside a flare-up", () => {
    expect(dailyLogLimitReached([{ date: "2026-12-24T08:00:00", created_at: "2026-12-24T08:00:00", is_dry_day: true }], now, now)).toBe(false);
  });
  it("blocks back-dating a second entry after one was saved today", () => {
    const savedToday = flare("2026-12-20T08:00:00", { created_at: "2026-12-24T09:00:00" });
    expect(dailyLogLimitReached([savedToday], new Date("2026-12-21T10:00:00"), now)).toBe(true);
  });
  it("blocks a second entry for a past day that already has one", () => {
    expect(dailyLogLimitReached([flare("2026-12-20T08:00:00")], new Date("2026-12-20T18:00:00"), now)).toBe(true);
  });
});

describe("one dry-day log a day", () => {
  const now = new Date("2026-12-24T15:00:00");
  const dry = (date: string, extra: object = {}) => ({ date, created_at: date, is_dry_day: true, ...extra });
  it("allows the first dry day of the day", () => {
    expect(dailyDryDayLimitReached([dry("2026-12-23T09:00:00")], now, now)).toBe(false);
  });
  it("blocks a second dry day on the same day", () => {
    expect(dailyDryDayLimitReached([dry("2026-12-24T08:00:00")], now, now)).toBe(true);
  });
  it("lets a flare-up already logged today stand beside a dry day", () => {
    expect(dailyDryDayLimitReached([flare("2026-12-24T08:00:00")], now, now)).toBe(false);
  });
  it("blocks back-dating a second dry day after one was saved today", () => {
    const savedToday = dry("2026-12-20T08:00:00", { created_at: "2026-12-24T09:00:00" });
    expect(dailyDryDayLimitReached([savedToday], new Date("2026-12-21T10:00:00"), now)).toBe(true);
  });
});
