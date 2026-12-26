import type { Category } from "../config";

export type Op = "multiply" | "divide";

/** One link in the estimation chain. */
export interface Assumption {
  name: string;
  value: number;
  /** Unit like "pianos/person" or "tunings/piano/year". */
  unit: string;
  op: Op;
  /** One-line reason this number is plausible. */
  why: string;
}

/**
 * One question. Shared by the hand-made bank and AI-generated questions.
 * The reference answer is deliberately NOT a field: code always computes it
 * from `assumptions` (see evaluate.ts).
 */
export interface Question {
  id: string;
  category: Category;
  prompt: string;
  targetUnit: string;
  assumptions: Assumption[];
  /** Exactly 3 once validated: breakdown, hardest-assumption ballpark, anchor. */
  hints: string[];
  sanityCheck: string;
  source: "bank" | "ai";
  /** A custom topic the player asked for. Set by the extension (never by the AI); such questions stay on that player's device. */
  topic?: string;
  /** Required when source is "ai". */
  modelId?: string;
  promptVersion?: string;
}

export type Result<T> = { ok: true; value: T } | { ok: false; errors: string[] };
