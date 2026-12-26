import { describe, expect, it } from "vitest";
import { rangeViz } from "../src/core/viz";

describe("rangeViz", () => {
  it("places a hit inside the range bar", () => {
    const v = rangeViz(30, 100, 54);
    expect(v.lowPct).toBeLessThan(v.answerPct);
    expect(v.answerPct).toBeLessThan(v.highPct);
  });
  it("places a miss to the right of the range when the answer is bigger", () => {
    const v = rangeViz(10, 50, 500);
    expect(v.answerPct).toBeGreaterThan(v.highPct);
  });
  it("places a miss to the left when the answer is smaller", () => {
    const v = rangeViz(100, 500, 5);
    expect(v.answerPct).toBeLessThan(v.lowPct);
  });
  it("keeps everything inside 0 to 100 and off the edges", () => {
    for (const [l, h, a] of [[1, 10, 1e9], [1e6, 1e7, 0.001], [5, 5, 5]] as const) {
      const v = rangeViz(l, h, a);
      for (const p of [v.lowPct, v.highPct, v.answerPct]) {
        expect(p).toBeGreaterThan(0);
        expect(p).toBeLessThan(100);
      }
    }
  });
  it("is symmetric on a log scale", () => {
    const v = rangeViz(10, 100, 31.6227766);
    expect(v.answerPct).toBeCloseTo(50, 3);
  });
});
