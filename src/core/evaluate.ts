import type { Assumption } from "./types";

export interface ChainStep {
  assumption: Assumption;
  before: number;
  after: number;
}

export interface ChainResult {
  reference: number;
  steps: ChainStep[];
}

/**
 * The ONLY place a reference answer comes from: start at 1, then apply each
 * assumption in order. Never read from storage or an LLM.
 */
export function evaluateChain(assumptions: readonly Assumption[]): ChainResult {
  let running = 1;
  const steps: ChainStep[] = [];
  for (const assumption of assumptions) {
    const before = running;
    running = assumption.op === "multiply" ? running * assumption.value : running / assumption.value;
    steps.push({ assumption, before, after: running });
  }
  return { reference: running, steps };
}
