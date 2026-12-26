import { validateQuestion } from "../core/validate";
import type { Question } from "../core/types";
import raw from "./bank.json";

let cached: Question[] | null = null;

/** The hand-made bank, run through the same validation pipeline as AI questions. */
export function loadBank(): Question[] {
  cached ??= (raw as unknown[]).flatMap((entry) => {
    const result = validateQuestion(entry);
    return result.ok ? [result.value.question] : [];
  });
  return cached;
}
