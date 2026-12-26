import { LIMITS } from "../config";

export interface Range {
  low: number;
  high: number;
}

export type RangeCheck = { ok: true } | { ok: false; message: string };

const SUFFIX: Readonly<Record<string, number>> = { k: 1e3, m: 1e6, b: 1e9 };
const NUMBER_INPUT = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)([kmb])?$/i;

/**
 * Turn what the player typed into a number. Commas and spaces are allowed,
 * and so is shorthand: 5k = 5,000, 2.5m = 2,500,000, 1b = 1,000,000,000.
 */
export function parseNumberInput(text: string): number | null {
  const cleaned = text.replace(/[,\s_]/g, "");
  const match = NUMBER_INPUT.exec(cleaned);
  if (!match) return null;
  const base = Number(match[1]);
  const factor = match[2] ? (SUFFIX[match[2].toLowerCase()] ?? 1) : 1;
  const n = base * factor;
  return Number.isFinite(n) ? n : null;
}

/**
 * Block submit with a friendly message (not counted as an attempt):
 * low > 0, low <= high, high / low <= 10.
 */
export function checkRange(low: number | null, high: number | null): RangeCheck {
  if (low === null || high === null) return { ok: false, message: "Enter both a low and a high number." };
  if (low <= 0) return { ok: false, message: "Your low number must be greater than 0." };
  if (low > high) return { ok: false, message: "Your low number can't be bigger than your high number." };
  // Tiny epsilon so floating point doesn't reject exactly 10x (e.g. 0.3 to 3).
  if (high / low > LIMITS.maxRangeRatio + 1e-9) {
    return {
      ok: false,
      message: `Too wide! Your high can be at most ${LIMITS.maxRangeRatio}x your low. Narrow it down.`,
    };
  }
  return { ok: true };
}

/** PASS if low <= reference <= high. Plain math; nothing else judges. */
export function isPass(range: Range, reference: number): boolean {
  return range.low <= reference && reference <= range.high;
}

/** The range a good player would give: reference / 3 to reference x 3. */
export function goodRange(reference: number): Range {
  return { low: reference / 3, high: reference * 3 };
}
