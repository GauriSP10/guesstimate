import { describe, expect, it } from "vitest";
import { validateQuestion } from "../src/core/validate";
import { pianoTuners } from "./fixtures";

function errorsFor(input: unknown): string {
  const r = validateQuestion(input);
  if (r.ok) throw new Error("expected validation to fail");
  return r.errors.join(" | ");
}

describe("validateQuestion", () => {
  it("accepts a good question and computes the reference in code", () => {
    const r = validateQuestion(pianoTuners);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.value.reference).toBeCloseTo(54, 9);
  });

  describe("schema stage", () => {
    it("rejects non-objects", () => {
      expect(errorsFor("nope")).toContain("object");
      expect(errorsFor(null)).toContain("object");
    });
    it("rejects missing and mistyped fields", () => {
      expect(errorsFor({ ...pianoTuners, prompt: 42 })).toContain("prompt must be a string");
      expect(errorsFor({ ...pianoTuners, assumptions: "x" })).toContain("assumptions must be an array");
      expect(errorsFor({ ...pianoTuners, source: "web" })).toContain("source");
    });
    it("rejects an unknown category", () => {
      expect(errorsFor({ ...pianoTuners, category: "Sports" })).toContain("category");
    });
    it("rejects a bad op and a non-numeric value", () => {
      const bad = pianoTuners.assumptions.map((a, i) => (i === 0 ? { ...a, op: "add", value: "7" } : a));
      const msg = errorsFor({ ...pianoTuners, assumptions: bad });
      expect(msg).toContain("assumptions[0].op");
      expect(msg).toContain("assumptions[0].value");
    });
    it("ignores a smuggled-in reference answer", () => {
      const r = validateQuestion({ ...pianoTuners, reference: 999999 });
      expect(r.ok).toBe(true);
      if (r.ok) {
        expect(r.value.reference).toBeCloseTo(54, 9);
        expect("reference" in r.value.question).toBe(false);
      }
    });
  });

  describe("hints stage", () => {
    it("requires exactly 3 hints", () => {
      expect(errorsFor({ ...pianoTuners, hints: ["a", "b"] })).toContain("exactly 3");
      expect(errorsFor({ ...pianoTuners, hints: ["a", "b", "c", "d"] })).toContain("exactly 3");
    });
    it("rejects blank hints", () => {
      expect(errorsFor({ ...pianoTuners, hints: ["a", "  ", "c"] })).toContain("hints[1] is empty");
    });
  });

  describe("bounds stage", () => {
    it("rejects zero, negative and infinite values", () => {
      for (const value of [0, -5, Infinity]) {
        const bad = pianoTuners.assumptions.map((a, i) => (i === 1 ? { ...a, value } : a));
        expect(errorsFor({ ...pianoTuners, assumptions: bad })).toContain("assumptions[1].value");
      }
    });
    it("rejects too few assumptions", () => {
      expect(errorsFor({ ...pianoTuners, assumptions: pianoTuners.assumptions.slice(0, 1), targetUnit: "people" })).toContain(
        "assumptions: need",
      );
    });
    it("rejects an implausibly large reference answer", () => {
      const huge = [
        { name: "a", value: 1e13, unit: "a", op: "multiply" as const, why: "w" },
        { name: "b", value: 1e13, unit: "b/a", op: "multiply" as const, why: "w" },
      ];
      expect(errorsFor({ ...pianoTuners, assumptions: huge, targetUnit: "b" })).toContain("plausible range");
    });
    it("requires modelId and promptVersion for AI questions", () => {
      expect(errorsFor({ ...pianoTuners, source: "ai" })).toContain("modelId");
      expect(validateQuestion({ ...pianoTuners, source: "ai", modelId: "m", promptVersion: "v1" }).ok).toBe(true);
    });
  });

  describe("dimension stage", () => {
    it("rejects chains that do not reduce to the target unit", () => {
      expect(errorsFor({ ...pianoTuners, targetUnit: "pianos" })).toContain("do not reduce");
    });
    it("rejects an op that is flipped", () => {
      const bad = pianoTuners.assumptions.map((a, i) => (i === 3 ? { ...a, op: "multiply" } : a));
      expect(errorsFor({ ...pianoTuners, assumptions: bad })).toContain("do not reduce");
    });
  });

  it("collects errors from several stages at once", () => {
    const msg = errorsFor({ ...pianoTuners, hints: ["a"], targetUnit: "pianos" });
    expect(msg).toContain("exactly 3");
    expect(msg).toContain("do not reduce");
  });
});
