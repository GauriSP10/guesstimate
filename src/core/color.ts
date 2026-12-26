// Turns one chosen color (a hue and a "strength") into a whole palette, and
// keeps the text readable. Pure functions: no DOM, so they are easy to test.

export type Mode = "light" | "dark";

export interface Palette {
  /** The exact color picked on the wheel: used for buttons, fills and borders. */
  accent: string;
  /** Same hue, adjusted so it is readable as TEXT on the page and on the soft tint. */
  accentText: string;
  /** Text color for use ON the accent: white, a dark shade, or black, whichever reads. */
  accentInk: string;
  accentSoft: string;
  bg: string;
  /** Only set in dark mode (light mode keeps white surfaces). */
  surface?: string;
  line?: string;
}

/** Wheel limits: strength is how far from the center (0 = gray, 1 = vivid). */
export const MIN_STRENGTH = 0.25;
export const MAX_STRENGTH = 1;

export const DEFAULT_CUSTOM = { hue: 175, strength: 0.6 };

const clamp = (n: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, n));

/** h in degrees, s and l in 0..1. Returns "#rrggbb". */
export function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const sat = clamp(s, 0, 1);
  const light = clamp(l, 0, 1);
  const k = (n: number): number => (n + hue / 30) % 12;
  const a = sat * Math.min(light, 1 - light);
  const channel = (n: number): number => light - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  const hex = (v: number): string => Math.round(v * 255).toString(16).padStart(2, "0");
  return `#${hex(channel(0))}${hex(channel(8))}${hex(channel(4))}`;
}

function luminance(hex: string): number {
  const to = (i: number): number => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * to(1) + 0.7152 * to(3) + 0.0722 * to(5);
}

/** WCAG contrast ratio, 1 (none) to 21 (black on white). */
export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const clampStrength = (strength: number): number => clamp(strength, MIN_STRENGTH, MAX_STRENGTH);

/** The first of white, a dark shade of the hue, or black that is readable on `accent`. */
function inkFor(accent: string, hue: number): string {
  for (const ink of ["#ffffff", hslToHex(hue, 0.4, 0.1), "#000000"]) {
    if (contrastRatio(ink, accent) >= 4.5) return ink;
  }
  return "#000000";
}

/** The color under the cursor on the wheel: the hue, mixed toward white as you near the center. */
export const wheelColor = (hue: number, strength: number): string => hslToHex(hue, 1, 1 - clampStrength(strength) / 2);

export function derivePalette(hue: number, strength: number, mode: Mode): Palette {
  const st = clampStrength(strength);
  let accent = wheelColor(hue, st);

  if (mode === "light") {
    const soft = hslToHex(hue, 0.3 + 0.3 * st, 0.92);
    const bg = hslToHex(hue, 0.1 + 0.1 * st, 0.955);
    const sat = 0.35 + 0.4 * st;
    let l = 0.46;
    let text = hslToHex(hue, sat, l);
    // Darken until it reads as text on the page and on the soft tint.
    while (Math.min(contrastRatio(text, bg), contrastRatio(text, soft)) < 4.5 && l > 0.1) {
      l -= 0.02;
      text = hslToHex(hue, sat, l);
    }
    return { accent, accentText: text, accentInk: inkFor(accent, hue), accentSoft: soft, bg };
  }

  const bg = hslToHex(hue, 0.18, 0.085);
  const soft = hslToHex(hue, 0.28 + 0.12 * st, 0.2);
  // A fill that is too dark would vanish against the dark page: lighten it a little.
  let fillL = 1 - st / 2;
  while (contrastRatio(accent, bg) < 3 && fillL < 0.95) {
    fillL += 0.03;
    accent = hslToHex(hue, 1, fillL);
  }
  const sat = 0.45 + 0.35 * st;
  let l = 0.7;
  let text = hslToHex(hue, sat, l);
  // Lighten until it reads as text on the page and on the soft tint.
  while (Math.min(contrastRatio(text, bg), contrastRatio(text, soft)) < 4.5 && l < 0.97) {
    l += 0.02;
    text = hslToHex(hue, sat, l);
  }
  return {
    accent,
    accentText: text,
    accentInk: inkFor(accent, hue),
    accentSoft: soft,
    bg,
    surface: hslToHex(hue, 0.16, 0.125),
    line: hslToHex(hue, 0.14, 0.2),
  };
}

/** True for a usable saved custom color. */
export function isCustomColor(v: unknown): v is { hue: number; strength: number } {
  if (typeof v !== "object" || v === null) return false;
  const { hue, strength } = v as { hue?: unknown; strength?: unknown };
  return typeof hue === "number" && Number.isFinite(hue) && typeof strength === "number" && Number.isFinite(strength);
}

export const normalizeCustom = (c: { hue: number; strength: number }): { hue: number; strength: number } => ({
  hue: ((c.hue % 360) + 360) % 360,
  strength: clampStrength(c.strength),
});
