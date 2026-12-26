import { LIMITS } from "../config";
import { evaluateChain, type ChainStep } from "./evaluate";
import { parseQuestion } from "./schema";
import type { Question, Result } from "./types";
import { checkChainDimensions } from "./units";

export interface ValidatedQuestion {
  question: Question;
  /** Computed by code from the assumption chain. */
  reference: number;
  steps: ChainStep[];
}

const blank = (s: string): boolean => s.trim() === "";

/** Exactly 3 non-empty hints of sane length. */
export function checkHints(q: Question): string[] {
  const errors: string[] = [];
  if (q.hints.length !== LIMITS.hintCount) {
    errors.push(`hints: expected exactly ${LIMITS.hintCount}, got ${q.hints.length}`);
  }
  q.hints.forEach((h, i) => {
    if (blank(h)) errors.push(`hints[${i}] is empty`);
    else if (h.length > LIMITS.maxHintLength) errors.push(`hints[${i}] is longer than ${LIMITS.maxHintLength} characters`);
  });
  return errors;
}

/** Plausible-size checks on text, assumption values and the computed reference. */
export function checkBounds(q: Question): string[] {
  const errors: string[] = [];
  if (blank(q.id)) errors.push("id is empty");
  if (blank(q.prompt)) errors.push("prompt is empty");
  else if (q.prompt.length > LIMITS.maxPromptLength) errors.push(`prompt is longer than ${LIMITS.maxPromptLength} characters`);
  if (blank(q.sanityCheck)) errors.push("sanityCheck is empty");
  if (q.source === "ai") {
    if (!q.modelId || blank(q.modelId)) errors.push("AI questions need a modelId");
    if (!q.promptVersion || blank(q.promptVersion)) errors.push("AI questions need a promptVersion");
  }

  const n = q.assumptions.length;
  if (n < LIMITS.minAssumptions || n > LIMITS.maxAssumptions) {
    errors.push(`assumptions: need ${LIMITS.minAssumptions} to ${LIMITS.maxAssumptions}, got ${n}`);
  }

  let valuesOk = true;
  q.assumptions.forEach((a, i) => {
    const path = `assumptions[${i}]`;
    if (blank(a.name)) errors.push(`${path}.name is empty`);
    if (blank(a.why)) errors.push(`${path}.why is empty`);
    else if (a.why.length > LIMITS.maxWhyLength) errors.push(`${path}.why is longer than ${LIMITS.maxWhyLength} characters`);
    if (!Number.isFinite(a.value) || a.value < LIMITS.valueMin || a.value > LIMITS.valueMax) {
      valuesOk = false;
      errors.push(`${path}.value must be a finite number between ${LIMITS.valueMin} and ${LIMITS.valueMax}`);
    }
  });

  if (valuesOk && n > 0) {
    const { reference } = evaluateChain(q.assumptions);
    if (!Number.isFinite(reference) || reference <= 0) {
      errors.push("reference answer must be finite and greater than 0");
    } else if (reference < LIMITS.referenceMin || reference > LIMITS.referenceMax) {
      errors.push(`reference answer ${reference} is outside the plausible range`);
    }
  }
  return errors;
}

/**
 * Full pipeline used for every bank entry and every AI question:
 * schema -> hints -> bounds -> dimensional analysis. All problems are collected.
 */
export function validateQuestion(input: unknown): Result<ValidatedQuestion> {
  const parsed = parseQuestion(input);
  if (!parsed.ok) return parsed;
  const question = parsed.value;

  const errors = [
    ...checkHints(question),
    ...checkBounds(question),
    ...checkChainDimensions(question.assumptions, question.targetUnit),
  ];
  if (errors.length > 0) return { ok: false, errors };

  const { reference, steps } = evaluateChain(question.assumptions);
  return { ok: true, value: { question, reference, steps } };
}
