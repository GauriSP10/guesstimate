import { describe, expect, it } from "vitest";
import {
  firstUnseen,
  isNearDuplicate,
  isVote,
  normalizePrompt,
  pickWeighted,
  quality,
  shouldHide,
  similarity,
  weight,
} from "../src/core/pool";

describe("duplicate detection", () => {
  it("normalizes case, punctuation and spacing", () => {
    expect(normalizePrompt("  How MANY piano-tuners, in Chicago?? ")).toBe("how many piano tuners in chicago");
  });

  it("treats rewordings of the same question as duplicates", () => {
    const a = "How many piano tuners work in Chicago?";
    expect(isNearDuplicate("How many piano tuners are there in Chicago?", [a])).toBe(true);
    expect(isNearDuplicate("HOW MANY PIANO TUNERS WORK IN CHICAGO", [a])).toBe(true);
  });

  it("keeps genuinely different questions", () => {
    const existing = ["How many piano tuners work in Chicago?", "How many cups of coffee does a city drink a day?"];
    expect(isNearDuplicate("About how many hours does a person sleep in a lifetime?", existing)).toBe(false);
    expect(isNearDuplicate("How many tennis balls fit in a school bus?", existing)).toBe(false);
  });

  it("is fine with an empty pool", () => {
    expect(isNearDuplicate("Anything at all", [])).toBe(false);
  });

  it("scores 0 when a question is only filler words", () => {
    expect(similarity("how many", "how much")).toBe(0);
  });
});

describe("recommend votes", () => {
  it("only accepts 1, -1 and 0", () => {
    expect([1, -1, 0].every(isVote)).toBe(true);
    expect([2, "1", null, undefined, 0.5].some(isVote)).toBe(false);
  });

  it("stays near 50% with few votes, and follows the votes as they grow", () => {
    expect(quality(0, 0)).toBe(0.5);
    expect(quality(1, 0)).toBeLessThan(0.7); // one vote can't decide
    expect(quality(40, 0)).toBeGreaterThan(0.9);
    expect(quality(0, 40)).toBeLessThan(0.1);
  });

  it("hides a question only after enough clear dislikes", () => {
    expect(shouldHide(0, 4)).toBe(false);
    expect(shouldHide(0, 5)).toBe(true);
    expect(shouldHide(3, 6)).toBe(false); // exactly twice the likes is not enough
    expect(shouldHide(2, 5)).toBe(true);
    expect(shouldHide(20, 6)).toBe(false);
  });

  it("weighs liked questions above disliked ones, and gives new ones a boost", () => {
    expect(weight(20, 1)).toBeGreaterThan(weight(5, 15));
    expect(weight(0, 0)).toBeGreaterThan(weight(0, 6));
    expect(weight(0, 0)).toBeGreaterThan(weight(3, 3)); // an unseen question beats a lukewarm one
  });
});

describe("pickWeighted", () => {
  const items = [
    { id: "good", up: 30, down: 1 },
    { id: "meh", up: 5, down: 5 },
    { id: "bad", up: 0, down: 20 },
  ];

  it("returns different items, never more than asked or available", () => {
    const picked = pickWeighted(items, 5, () => 0.5);
    expect(new Set(picked.map((p) => p.id)).size).toBe(3);
    expect(pickWeighted(items, 2).length).toBe(2);
    expect(pickWeighted([], 3)).toEqual([]);
  });

  it("picks the best-liked one first most of the time", () => {
    let wins = 0;
    for (let i = 0; i < 400; i++) if (pickWeighted(items, 1)[0]?.id === "good") wins++;
    expect(wins).toBeGreaterThan(200);
  });

  it("still lets the worst through sometimes, so nothing is locked out", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 2000; i++) {
      const first = pickWeighted(items, 1)[0];
      if (first) seen.add(first.id);
    }
    expect(seen.has("bad")).toBe(true);
  });
});

describe("firstUnseen", () => {
  it("skips questions the player already saw", () => {
    const list = [{ id: "a" }, { id: "b" }, { id: "c" }];
    expect(firstUnseen(list, new Set(["a", "b"]))?.id).toBe("c");
    expect(firstUnseen(list, new Set(["a", "b", "c"]))).toBeUndefined();
  });
});
