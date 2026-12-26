import { describe, expect, it } from "vitest";
import { CATEGORIES } from "../src/config";
import bank from "../src/data/bank.json";
import { validateQuestion } from "../src/core/validate";

const entries = bank as unknown[];

describe("bank.json", () => {
  it("has 12 questions with unique ids", () => {
    expect(entries).toHaveLength(12);
    const ids = entries.map((e) => (e as { id: string }).id);
    expect(new Set(ids).size).toBe(12);
  });

  it("has exactly 2 questions per category", () => {
    for (const category of CATEGORIES) {
      const count = entries.filter((e) => (e as { category: string }).category === category).length;
      expect(count, category).toBe(2);
    }
  });

  it.each(entries.map((e) => [(e as { id: string }).id, e] as const))("%s passes the full validation pipeline", (_id, entry) => {
    const r = validateQuestion(entry);
    expect(r.ok ? [] : r.errors).toEqual([]);
    if (r.ok) {
      expect(r.value.question.source).toBe("bank");
      expect(r.value.reference).toBeGreaterThan(0);
    }
  });
});
