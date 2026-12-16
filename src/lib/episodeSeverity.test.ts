import { describe, expect, it } from "bun:test";
import { hasSelectedSeverity } from "./episodeSeverity";

describe("explicit HDSS choice", () => {
  it("does not allow an unselected grade", () => {
    expect(hasSelectedSeverity(null)).toBe(false);
    expect(hasSelectedSeverity(undefined)).toBe(false);
  });
  it("accepts each chosen grade and rejects values outside the scale", () => {
    for (const grade of [1, 2, 3, 4]) expect(hasSelectedSeverity(grade)).toBe(true);
    for (const value of [0, 5, 2.5, "3"]) expect(hasSelectedSeverity(value)).toBe(false);
  });
});
