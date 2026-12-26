const SUPERSCRIPT: Readonly<Record<string, string>> = {
  "0": "⁰", "1": "¹", "2": "²", "3": "³", "4": "⁴", "5": "⁵", "6": "⁶", "7": "⁷", "8": "⁸", "9": "⁹", "-": "⁻",
};

/** Show "km^2" as "km²" (display only; the stored unit text is unchanged). */
export function formatUnit(unit: string): string {
  return unit.replace(/\^(-?\d+)/g, (_match, exponent: string) =>
    [...exponent].map((c) => SUPERSCRIPT[c] ?? c).join(""),
  );
}

/** Friendly number text: thousands separators, limited significant digits. */
export function formatNumber(n: number, significantDigits = 3): string {
  if (!Number.isFinite(n)) return String(n);
  if (n === 0) return "0";
  const abs = Math.abs(n);
  if (abs >= 1e15 || abs < 1e-3) return n.toExponential(Math.max(significantDigits - 1, 0));
  const rounded = Number(n.toPrecision(significantDigits));
  return rounded.toLocaleString("en-US", { maximumFractionDigits: 9 });
}
