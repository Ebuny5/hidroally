import { describe, expect, it } from "bun:test";
import { errorReport, isDeveloperEmail } from "./developerAccess";

describe("who sees error details", () => {
  it("is the developer account only, however the address is typed", async () => {
    expect(await isDeveloperEmail("giftyaruwajoye@gmail.com")).toBe(true);
    expect(await isDeveloperEmail(" GiftyAruwajoye@Gmail.com ")).toBe(true);
  });

  it("is never a patient or a signed-out visitor", async () => {
    expect(await isDeveloperEmail("patient@example.com")).toBe(false);
    expect(await isDeveloperEmail("")).toBe(false);
    expect(await isDeveloperEmail(null)).toBe(false);
  });

  it("copies the error and the page it happened on", () => {
    const report = errorReport(new TypeError("Cannot read properties of null"), "\n    at Home", "/home");
    expect(report).toContain("Page: /home");
    expect(report).toContain("TypeError: Cannot read properties of null");
    expect(report).toContain("at Home");
  });
});
