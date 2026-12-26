import { describe, expect, it } from "vitest";
import { categorySetKey, pickBankQuestion } from "../src/core/pick";
import { loadBank } from "../src/data/bank";

const bank = loadBank();

describe("loadBank", () => {
  it("loads all 12 validated questions", () => {
    expect(bank).toHaveLength(12);
  });
});

describe("pickBankQuestion", () => {
  it("only picks from the chosen categories", () => {
    for (let i = 0; i < 20; i++) {
      const q = pickBankQuestion(bank, ["Food & Drink"], [], Math.random);
      expect(q?.category).toBe("Food & Drink");
    }
  });
  it("prefers questions not asked yet", () => {
    const food = bank.filter((q) => q.category === "Food & Drink");
    const asked = [food[0]?.id ?? ""];
    for (let i = 0; i < 20; i++) {
      expect(pickBankQuestion(bank, ["Food & Drink"], asked)?.id).toBe(food[1]?.id);
    }
  });
  it("repeats once all are asked, but not the one just asked", () => {
    const food = bank.filter((q) => q.category === "Food & Drink").map((q) => q.id);
    for (let i = 0; i < 20; i++) {
      expect(pickBankQuestion(bank, ["Food & Drink"], food)?.id).toBe(food[0]);
    }
  });
  it("returns null when nothing matches", () => {
    expect(pickBankQuestion([], ["Food & Drink"], [])).toBeNull();
  });
});

describe("categorySetKey", () => {
  it("ignores order", () => {
    expect(categorySetKey(["Food & Drink", "Everyday Life"])).toBe(categorySetKey(["Everyday Life", "Food & Drink"]));
  });
});
