import { describe, expect, it } from "bun:test";
import { COUNTRIES, findCountry, searchCountries } from "./countries";

describe("country list", () => {
  it("is A–Z with one entry per country, including Nigeria and Somalia", () => {
    const names = COUNTRIES.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "en")));
    expect(new Set(COUNTRIES.map((c) => c.code)).size).toBe(COUNTRIES.length);
    expect(names).toContain("Nigeria");
    expect(names).toContain("Somalia");
  });

  it("finds a country from two or three typed letters, names starting with them first", () => {
    expect(searchCountries("Nig").map((c) => c.name)).toEqual(["Niger", "Nigeria"]);
    expect(searchCountries("som")[0].name).toBe("Somalia");
    expect(searchCountries("cote")[0].name).toBe("Côte d’Ivoire");
    expect(searchCountries("usa")[0].name).toBe("United States");
    expect(searchCountries("zzzz")).toEqual([]);
  });

  it("recognises a country typed by hand before the list existed", () => {
    expect(findCountry("nigeria")?.code).toBe("NG");
    expect(findCountry(" U.S.A. ")?.code).toBe("US");
    expect(findCountry("UK")?.code).toBe("GB");
    expect(findCountry("Ivory Coast")?.code).toBe("CI");
    expect(findCountry("Atlantis")).toBeNull();
    expect(findCountry("")).toBeNull();
  });
});
