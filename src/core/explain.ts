import { evaluateChain } from "./evaluate";
import { formatNumber, formatUnit } from "./format";
import { goodRange } from "./scoring";
import type { Question } from "./types";

/**
 * The explanation has the same six sections every time; the question data only
 * fills the slots. This returns plain data so the UI can lay it out freely.
 */
export interface Explanation {
  /** 1. What we're estimating */
  estimating: string;
  /** 2. Break it into pieces */
  pieces: string[];
  /** 3. Assumptions */
  assumptions: { name: string; valueText: string; unit: string; why: string }[];
  /** 4. Combine */
  combine: { expression: string; resultText: string; unit: string };
  /** 5. Sanity check */
  sanityCheck: string;
  /** 6. Final estimate, plus the range a good player would give */
  final: { estimateText: string; unit: string; goodLowText: string; goodHighText: string };
}

export function buildExplanation(q: Question): Explanation {
  const { reference } = evaluateChain(q.assumptions);

  const pieces = q.assumptions.map((a, i) => {
    const verb = i === 0 ? "Start with" : a.op === "multiply" ? "Multiply by" : "Divide by";
    return `${verb} ${a.name}`;
  });

  const expression = q.assumptions
    .map((a, i) => {
      const part = `${formatNumber(a.value, 6)} ${formatUnit(a.unit)}`;
      if (i === 0) return part;
      return `${a.op === "multiply" ? "×" : "÷"} ${part}`;
    })
    .join(" ");

  const good = goodRange(reference);

  return {
    estimating: `${q.prompt} (answer in ${q.targetUnit})`,
    pieces,
    assumptions: q.assumptions.map((a) => ({
      name: a.name,
      valueText: formatNumber(a.value, 6),
      unit: formatUnit(a.unit),
      why: a.why,
    })),
    combine: { expression, resultText: formatNumber(reference), unit: q.targetUnit },
    sanityCheck: q.sanityCheck,
    final: {
      estimateText: formatNumber(reference),
      unit: q.targetUnit,
      goodLowText: formatNumber(good.low),
      goodHighText: formatNumber(good.high),
    },
  };
}
