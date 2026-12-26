import type { Assumption, Result } from "./types";

/** Base unit -> exponent. Zero exponents are never stored. */
export type Dimensions = Readonly<Record<string, number>>;

const DIMENSIONLESS = new Set(["1", "unitless", "dimensionless", "ratio", "fraction", "percent"]);

const IRREGULAR: Readonly<Record<string, string>> = {
  people: "person",
  children: "child",
  men: "man",
  women: "woman",
  mice: "mouse",
  feet: "foot",
  teeth: "tooth",
};

/**
 * Crude singularizer so "pianos" and "piano" count as the same base unit.
 * It only has to be consistent: a mismatch is rejected by the validator,
 * never silently accepted.
 */
export function singularize(word: string): string {
  const w = word.toLowerCase();
  const irregular = IRREGULAR[w];
  if (irregular) return irregular;
  if (w.length > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (w.length > 4 && /(sses|xes|ches|shes)$/.test(w)) return w.slice(0, -2);
  if (w.length > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

const FACTOR = /^([a-z][a-z0-9_-]*|1)(?:\^(-?\d+))?$/;

/**
 * Parse "tunings/piano/year" into a dimension vector.
 * Grammar: terms separated by "/" (first = numerator, the rest divide);
 * each term is factors joined by "*", each factor is name or name^int.
 */
export function parseUnit(unit: string): Result<Dimensions> {
  const text = unit.trim().toLowerCase();
  if (text === "") return { ok: false, errors: ["unit is empty"] };

  const dims: Record<string, number> = {};
  const terms = text.split("/");
  for (const [termIndex, term] of terms.entries()) {
    const sign = termIndex === 0 ? 1 : -1;
    for (const rawFactor of term.split("*")) {
      const match = FACTOR.exec(rawFactor.trim());
      if (!match) {
        return {
          ok: false,
          errors: [`unit "${unit}" has an invalid part "${rawFactor.trim()}" (use single words like "pianos/person")`],
        };
      }
      const name = match[1] ?? "";
      if (DIMENSIONLESS.has(name)) continue;
      const exponent = match[2] === undefined ? 1 : Number(match[2]);
      const base = singularize(name);
      dims[base] = (dims[base] ?? 0) + sign * exponent;
    }
  }
  return { ok: true, value: clean(dims) };
}

function clean(dims: Record<string, number>): Dimensions {
  const out: Record<string, number> = {};
  for (const [key, exp] of Object.entries(dims)) {
    if (exp !== 0) out[key] = exp;
  }
  return out;
}

export function addDimensions(a: Dimensions, b: Dimensions, sign: 1 | -1): Dimensions {
  const out: Record<string, number> = { ...a };
  for (const [key, exp] of Object.entries(b)) {
    out[key] = (out[key] ?? 0) + sign * exp;
  }
  return clean(out);
}

export function dimensionsEqual(a: Dimensions, b: Dimensions): boolean {
  const aKeys = Object.keys(a);
  return aKeys.length === Object.keys(b).length && aKeys.every((k) => a[k] === b[k]);
}

export function dimensionsToString(d: Dimensions): string {
  const parts = Object.entries(d)
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([k, e]) => (e === 1 ? k : `${k}^${e}`));
  return parts.length === 0 ? "dimensionless" : parts.join(" * ");
}

/**
 * Dimensional analysis of a whole chain: start dimensionless, add each
 * assumption's dimensions (multiply) or subtract them (divide), and require
 * the result to equal the target unit. Returns a list of problems (empty = ok).
 */
export function checkChainDimensions(assumptions: readonly Assumption[], targetUnit: string): string[] {
  const errors: string[] = [];
  const target = parseUnit(targetUnit);
  if (!target.ok) errors.push(`targetUnit: ${target.errors.join("; ")}`);

  let running: Dimensions = {};
  for (const [i, a] of assumptions.entries()) {
    const parsed = parseUnit(a.unit);
    if (!parsed.ok) {
      errors.push(`assumptions[${i}].unit: ${parsed.errors.join("; ")}`);
      continue;
    }
    running = addDimensions(running, parsed.value, a.op === "multiply" ? 1 : -1);
  }
  if (errors.length > 0) return errors;

  if (target.ok && !dimensionsEqual(running, target.value)) {
    errors.push(
      `units do not reduce to the target: chain gives "${dimensionsToString(running)}" but targetUnit is "${dimensionsToString(target.value)}"`,
    );
  }
  return errors;
}
