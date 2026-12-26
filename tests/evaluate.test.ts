import { describe, expect, it } from "vitest";
import { evaluateChain } from "../src/core/evaluate";
import { pianoTuners } from "./fixtures";

describe("evaluateChain", () => {
  it("starts at 1 and applies each op in order", () => {
    const { reference, steps } = evaluateChain(pianoTuners.assumptions);
    expect(reference).toBeCloseTo(54, 9);
    expect(steps).toHaveLength(4);
    expect(steps[0]?.before).toBe(1);
    expect(steps[0]?.after).toBe(2_700_000);
    expect(steps[3]?.after).toBeCloseTo(54, 9);
  });
  it("divides for the divide op", () => {
    const a = { name: "x", unit: "u", why: "w" };
    const { reference } = evaluateChain([
      { ...a, value: 100, op: "multiply" },
      { ...a, value: 4, op: "divide" },
    ]);
    expect(reference).toBe(25);
  });
  it("returns 1 for an empty chain", () => {
    expect(evaluateChain([]).reference).toBe(1);
  });
});
