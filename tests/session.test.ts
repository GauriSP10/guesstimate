import { describe, expect, it } from "vitest";
import {
  beginQuestion,
  endSession,
  isSession,
  phaseOf,
  revealHint,
  setDraft,
  startSession,
  submitAnswer,
  summarize,
} from "../src/core/session";
import { pianoTuners } from "./fixtures";

// pianoTuners reference = 54
const fresh = () => beginQuestion(startSession(["Places & Cities"], false, 1000), pianoTuners);

describe("session flow", () => {
  it("starts in the playing phase with no hints", () => {
    const s = fresh();
    expect(phaseOf(s)).toBe("playing");
    expect(s.current?.hintsRevealed).toBe(0);
  });

  it("reveals hints one at a time, up to 3", () => {
    let s = fresh();
    for (let i = 0; i < 5; i++) s = revealHint(s);
    expect(s.current?.hintsRevealed).toBe(3);
  });

  it("passes when the reference is inside the range, computed by code", () => {
    const s = submitAnswer(fresh(), { low: 30, high: 100 });
    expect(phaseOf(s)).toBe("result");
    expect(s.entries[0]).toMatchObject({ pass: true, reference: expect.closeTo(54, 9) });
  });

  it("fails when the reference is outside the range", () => {
    const s = submitAnswer(fresh(), { low: 100, high: 500 });
    expect(s.entries[0]?.pass).toBe(false);
  });

  it("records how many hints were used and hints never change pass/fail", () => {
    const withHints = submitAnswer(revealHint(revealHint(fresh())), { low: 30, high: 100 });
    const without = submitAnswer(fresh(), { low: 30, high: 100 });
    expect(withHints.entries[0]?.hintsUsed).toBe(2);
    expect(withHints.entries[0]?.pass).toBe(without.entries[0]?.pass);
  });

  it("ignores an invalid range: no attempt is recorded", () => {
    for (const range of [{ low: 0, high: 5 }, { low: 10, high: 5 }, { low: 1, high: 100 }]) {
      const s = submitAnswer(fresh(), range);
      expect(s.entries).toHaveLength(0);
      expect(phaseOf(s)).toBe("playing");
    }
  });

  it("cannot be answered twice or get hints after answering", () => {
    const answered = submitAnswer(fresh(), { low: 30, high: 100 });
    expect(submitAnswer(answered, { low: 1, high: 2 }).entries).toHaveLength(1);
    expect(revealHint(answered).current?.hintsRevealed).toBe(0);
  });

  it("keeps the typed draft and drops it once answered", () => {
    const s = setDraft(fresh(), "30", "1");
    expect(s.current?.draft).toEqual({ low: "30", high: "1" });
    expect(submitAnswer(s, { low: 30, high: 100 }).current?.draft).toBeUndefined();
  });

  it("moves to the summary when ended", () => {
    expect(phaseOf(endSession(fresh()))).toBe("summary");
  });
});

describe("summarize", () => {
  it("totals passes and hints across the session", () => {
    let s = submitAnswer(revealHint(revealHint(fresh())), { low: 30, high: 100 });
    s = beginQuestion(s, pianoTuners);
    s = submitAnswer(revealHint(revealHint(revealHint(s))), { low: 100, high: 500 });
    expect(summarize(s)).toMatchObject({ total: 2, passed: 1, hintsUsed: 5, text: "1 of 2 passed, 5 hints used" });
  });
  it("uses the singular for one hint", () => {
    const s = submitAnswer(revealHint(fresh()), { low: 30, high: 100 });
    expect(summarize(s).text).toBe("1 of 1 passed, 1 hint used");
  });
});

describe("isSession", () => {
  it("accepts a real session and rejects junk", () => {
    expect(isSession(fresh())).toBe(true);
    expect(isSession(null)).toBe(false);
    expect(isSession({ entries: 1 })).toBe(false);
  });
});

describe("session entries keep the question", () => {
  it("stores the full question so the summary can reopen its details", () => {
    const s = endSession(submitAnswer(fresh(), { low: 40, high: 60 }));
    expect(s.entries[0]?.question).toEqual(pianoTuners);
    expect(s.entries[0]?.question?.assumptions.length).toBeGreaterThan(0);
  });
});
