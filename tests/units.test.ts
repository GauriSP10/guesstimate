import { describe, expect, it } from "vitest";
import { checkChainDimensions, dimensionsEqual, parseUnit, singularize } from "../src/core/units";
import { pianoTuners } from "./fixtures";

function dims(unit: string) {
  const r = parseUnit(unit);
  if (!r.ok) throw new Error(r.errors.join(", "));
  return r.value;
}

describe("singularize", () => {
  it("handles regular, -ies, -ches and irregular plurals", () => {
    expect(singularize("pianos")).toBe("piano");
    expect(singularize("batteries")).toBe("battery");
    expect(singularize("benches")).toBe("bench");
    expect(singularize("glasses")).toBe("glass");
    expect(singularize("people")).toBe("person");
  });
  it("leaves short and singular words alone", () => {
    expect(singularize("gas")).toBe("gas");
    expect(singularize("kg")).toBe("kg");
    expect(singularize("glass")).toBe("glass");
  });
});

describe("parseUnit", () => {
  it("parses numerator and denominators", () => {
    expect(dims("tunings/piano/year")).toEqual({ tuning: 1, piano: -1, year: -1 });
  });
  it("treats plural and singular as the same unit", () => {
    expect(dimensionsEqual(dims("pianos/person"), dims("piano/people"))).toBe(true);
  });
  it("supports exponents and products", () => {
    expect(dims("km^2")).toEqual({ km: 2 });
    expect(dims("people/m^2")).toEqual({ person: 1, m: -2 });
    expect(dims("car*year")).toEqual({ car: 1, year: 1 });
  });
  it("treats ratio, fraction and 1 as dimensionless", () => {
    expect(dims("ratio")).toEqual({});
    expect(dims("1/year")).toEqual({ year: -1 });
  });
  it("cancels matching terms", () => {
    expect(dims("kg/kg")).toEqual({});
  });
  it.each(["", "  ", "a//b", "/year", "traffic lights", "kg^x", "per day", "$/person"])("rejects %j", (bad) => {
    expect(parseUnit(bad).ok).toBe(false);
  });
});

describe("checkChainDimensions", () => {
  it("accepts a chain that reduces to the target", () => {
    expect(checkChainDimensions(pianoTuners.assumptions, pianoTuners.targetUnit)).toEqual([]);
  });
  it("rejects a flipped operation", () => {
    const flipped = pianoTuners.assumptions.map((a, i) => (i === 3 ? { ...a, op: "multiply" as const } : a));
    expect(checkChainDimensions(flipped, "tuners")).not.toEqual([]);
  });
  it("rejects the wrong target unit", () => {
    expect(checkChainDimensions(pianoTuners.assumptions, "pianos")).not.toEqual([]);
  });
  it("rejects an unparseable assumption unit", () => {
    const bad = pianoTuners.assumptions.map((a, i) => (i === 1 ? { ...a, unit: "pianos per person" } : a));
    expect(checkChainDimensions(bad, "tuners")[0]).toContain("assumptions[1].unit");
  });
  it("accepts rate targets such as dollars/year", () => {
    const chain = [
      { name: "a", value: 1, unit: "shop", op: "multiply" as const, why: "w" },
      { name: "b", value: 300, unit: "customers/shop/day", op: "multiply" as const, why: "w" },
      { name: "c", value: 360, unit: "days/year", op: "multiply" as const, why: "w" },
      { name: "d", value: 6, unit: "dollars/customer", op: "multiply" as const, why: "w" },
    ];
    expect(checkChainDimensions(chain, "dollars/year")).toEqual([]);
  });
});
