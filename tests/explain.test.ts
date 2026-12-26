import { describe, expect, it } from "vitest";
import { buildExplanation } from "../src/core/explain";
import { pianoTuners } from "./fixtures";

describe("buildExplanation", () => {
  const e = buildExplanation(pianoTuners);

  it("fills every slot from the question data", () => {
    expect(e.estimating).toContain(pianoTuners.prompt);
    expect(e.pieces).toEqual([
      "Start with city population",
      "Multiply by pianos per person",
      "Multiply by tunings per piano per year",
      "Divide by tunings one tuner does per year",
    ]);
    expect(e.assumptions).toHaveLength(4);
    expect(e.assumptions[1]).toMatchObject({ valueText: "0.02", unit: "pianos/person" });
    expect(e.sanityCheck).toBe(pianoTuners.sanityCheck);
  });

  it("shows the calculation and the code-computed result", () => {
    expect(e.combine.expression).toBe(
      "2,700,000 people × 0.02 pianos/person × 1 tunings/piano/year ÷ 1,000 tunings/tuner/year",
    );
    expect(e.combine.resultText).toBe("54");
  });

  it("gives the good-player range as reference / 3 to reference x 3", () => {
    expect(e.final).toMatchObject({ estimateText: "54", goodLowText: "18", goodHighText: "162" });
  });
});
