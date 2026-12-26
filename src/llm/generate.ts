import { AI, type Category } from "../config";
import { validateQuestion } from "../core/validate";
import type { Question } from "../core/types";
import { LLMError, type LLMProvider } from "./provider";

export type GenerateOutcome =
  | { ok: true; question: Question; attempts: number }
  /** `error` is set for rate-limit/network/auth problems; null when every attempt just failed validation. */
  | { ok: false; error: LLMError | null; attempts: number; problems: string[] };

/**
 * One provider call + the full validation pipeline, retried up to
 * AI.maxRetries times. Bad output is discarded, never shown. Rate-limit,
 * network and auth errors stop immediately (retrying would not help).
 */
export async function generateValidatedQuestion(
  provider: LLMProvider,
  categories: readonly Category[],
  avoidList: readonly string[],
  maxRetries: number = AI.maxRetries,
  topics: readonly string[] = [],
): Promise<GenerateOutcome> {
  const problems: string[] = [];
  const avoidSet = new Set(avoidList.map((p) => p.trim().toLowerCase()));
  let attempts = 0;

  for (let i = 0; i <= maxRetries; i++) {
    attempts++;
    let raw: unknown;
    try {
      raw = await provider.generateQuestion(categories, avoidList, topics);
    } catch (e) {
      if (e instanceof LLMError && e.kind !== "bad_response") {
        return { ok: false, error: e, attempts, problems };
      }
      problems.push(e instanceof Error ? e.message : "provider failed");
      continue;
    }

    const result = validateQuestion(raw);
    if (!result.ok) {
      problems.push(...result.errors);
      continue;
    }
    const question = result.value.question;
    if (question.source !== "ai") {
      problems.push("question was not marked as AI-generated");
      continue;
    }
    if (question.topic !== undefined) {
      // A topic question must be about a topic this player asked for. Its category is just the nearest fit.
      if (!topics.some((t) => t.toLowerCase() === question.topic?.toLowerCase())) {
        problems.push("question was about a topic that was not chosen");
        continue;
      }
    } else if (!categories.includes(question.category)) {
      problems.push(`category "${question.category}" was not one of the chosen categories`);
      continue;
    }
    if (avoidSet.has(question.prompt.trim().toLowerCase())) {
      problems.push("question repeats a recent prompt");
      continue;
    }
    return { ok: true, question, attempts };
  }
  return { ok: false, error: null, attempts, problems };
}
