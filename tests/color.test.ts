import { describe, expect, it } from "vitest";
import { contrastRatio, derivePalette, hslToHex, isCustomColor, normalizeCustom, wheelColor } from "../src/core/color";

describe("hslToHex", () => {
  it("converts the primary colors", () => {
    expect(hslToHex(0, 1, 0.5)).toBe("#ff0000");
    expect(hslToHex(120, 1, 0.5)).toBe("#00ff00");
    expect(hslToHex(240, 1, 0.5)).toBe("#0000ff");
  });
  it("handles white, black and wrap-around hues", () => {
    expect(hslToHex(0, 0, 1)).toBe("#ffffff");
    expect(hslToHex(0, 0, 0)).toBe("#000000");
    expect(hslToHex(360, 1, 0.5)).toBe(hslToHex(0, 1, 0.5));
    expect(hslToHex(-120, 1, 0.5)).toBe(hslToHex(240, 1, 0.5));
  });
});

describe("contrastRatio", () => {
  it("is 21 for black on white and 1 for the same color", () => {
    expect(contrastRatio("#000000", "#ffffff")).toBeCloseTo(21, 1);
    expect(contrastRatio("#336699", "#336699")).toBeCloseTo(1, 5);
  });
});

describe("derivePalette keeps text readable for every hue", () => {
  const hues = Array.from({ length: 24 }, (_, i) => i * 15);
  const strengths = [0.25, 0.6, 1];

  it.each(hues)("light mode, hue %i", (hue) => {
    for (const strength of strengths) {
      const p = derivePalette(hue, strength, "light");
      expect(p.accent).toBe(wheelColor(hue, strength)); // the picked color is used as is
      expect(contrastRatio(p.accentInk, p.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.accentText, p.accentSoft)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.accentText, p.bg)).toBeGreaterThanOrEqual(4.5);
      expect(p.surface).toBeUndefined();
    }
  });

  it.each(hues)("dark mode, hue %i", (hue) => {
    for (const strength of strengths) {
      const p = derivePalette(hue, strength, "dark");
      expect(contrastRatio(p.accentInk, p.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.accent, p.bg)).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(p.accentText, p.bg)).toBeGreaterThanOrEqual(4.5);
      expect(contrastRatio(p.accentText, p.accentSoft)).toBeGreaterThanOrEqual(4.5);
      expect(p.surface).toBeDefined();
    }
  });

  it("returns well-formed hex colors", () => {
    const p = derivePalette(200, 0.7, "dark");
    for (const c of Object.values(p)) expect(c).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("custom color values", () => {
  it("accepts numbers and rejects junk", () => {
    expect(isCustomColor({ hue: 10, strength: 0.5 })).toBe(true);
    expect(isCustomColor({ hue: "10", strength: 0.5 })).toBe(false);
    expect(isCustomColor(null)).toBe(false);
    expect(isCustomColor({ hue: NaN, strength: 0.5 })).toBe(false);
  });
  it("normalizes out-of-range values", () => {
    expect(normalizeCustom({ hue: 400, strength: 5 })).toEqual({ hue: 40, strength: 1 });
    expect(normalizeCustom({ hue: -10, strength: 0 })).toEqual({ hue: 350, strength: 0.25 });
  });
});
