import { describe, expect, it } from "vitest";
import { formatNumber, formatUnit } from "../src/core/format";
import { checkRange, goodRange, isPass, parseNumberInput } from "../src/core/scoring";

describe("parseNumberInput", () => {
  it("accepts commas and spaces", () => {
    expect(parseNumberInput("1,200")).toBe(1200);
    expect(parseNumberInput(" 2 500 ")).toBe(2500);
    expect(parseNumberInput("0.5")).toBe(0.5);
  });
  it("accepts k, m and b shorthand", () => {
    expect(parseNumberInput("5k")).toBe(5000);
    expect(parseNumberInput("2.5M")).toBe(2_500_000);
    expect(parseNumberInput("1b")).toBe(1_000_000_000);
    expect(parseNumberInput(".5k")).toBe(500);
    expect(parseNumberInput("1,200 K")).toBe(1_200_000);
    expect(parseNumberInput("1e3")).toBe(1000);
  });
  it("rejects malformed shorthand", () => {
    expect(parseNumberInput("5kk")).toBeNull();
    expect(parseNumberInput("k5")).toBeNull();
    expect(parseNumberInput("5 million")).toBeNull();
    expect(parseNumberInput("1.2.3")).toBeNull();
  });
  it("returns null for empty or non-numeric input", () => {
    expect(parseNumberInput("")).toBeNull();
    expect(parseNumberInput("abc")).toBeNull();
    expect(parseNumberInput("Infinity")).toBeNull();
  });
});

describe("checkRange", () => {
  it("accepts a valid range, including exactly 10x", () => {
    expect(checkRange(10, 100).ok).toBe(true);
    expect(checkRange(5, 5).ok).toBe(true);
    expect(checkRange(0.3, 3).ok).toBe(true);
  });
  it("blocks missing numbers", () => {
    expect(checkRange(null, 5).ok).toBe(false);
    expect(checkRange(5, null).ok).toBe(false);
  });
  it("blocks low <= 0", () => {
    expect(checkRange(0, 5).ok).toBe(false);
    expect(checkRange(-1, 5).ok).toBe(false);
  });
  it("blocks low > high", () => {
    const r = checkRange(10, 5);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("bigger");
  });
  it("blocks ranges wider than 10x", () => {
    const r = checkRange(10, 101);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.message).toContain("10x");
  });
});

describe("isPass", () => {
  const range = { low: 10, high: 100 };
  it("passes inside and on the edges", () => {
    expect(isPass(range, 50)).toBe(true);
    expect(isPass(range, 10)).toBe(true);
    expect(isPass(range, 100)).toBe(true);
  });
  it("fails outside", () => {
    expect(isPass(range, 9.99)).toBe(false);
    expect(isPass(range, 100.01)).toBe(false);
  });
});

describe("goodRange", () => {
  it("is reference / 3 to reference x 3", () => {
    expect(goodRange(30)).toEqual({ low: 10, high: 90 });
  });
});

describe("formatUnit", () => {
  it("turns exponents into superscripts for display", () => {
    expect(formatUnit("km^2")).toBe("km²");
    expect(formatUnit("people/m^2")).toBe("people/m²");
    expect(formatUnit("s^-1")).toBe("s⁻¹");
  });
  it("leaves other units alone", () => {
    expect(formatUnit("tunings/piano/year")).toBe("tunings/piano/year");
  });
});

describe("formatNumber", () => {
  it("uses separators and 3 significant digits", () => {
    expect(formatNumber(14400)).toBe("14,400");
    expect(formatNumber(7358400)).toBe("7,360,000");
    expect(formatNumber(209.09)).toBe("209");
    expect(formatNumber(0.02)).toBe("0.02");
  });
  it("honors more significant digits", () => {
    expect(formatNumber(2_700_000, 6)).toBe("2,700,000");
  });
  it("uses exponent notation for tiny and huge values", () => {
    expect(formatNumber(0.0001)).toBe("1.00e-4");
    expect(formatNumber(2e16)).toBe("2.00e+16");
  });
});
