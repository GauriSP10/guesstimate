import type { Category } from "../config";

/**
 * A source of AI-drafted questions. It returns UNTRUSTED data: callers must
 * run it through validateQuestion() before anyone sees it. The model never
 * supplies a reference answer and never judges a player's attempt.
 */
export interface LLMProvider {
  isAvailable(): Promise<boolean>;
  generateQuestion(categories: readonly Category[], avoidList: readonly string[], topics?: readonly string[]): Promise<unknown>;
}

export type LLMErrorKind = "rate_limit" | "network" | "auth" | "bad_response";

/** Messages never contain the API key or any request header. */
export class LLMError extends Error {
  readonly kind: LLMErrorKind;
  constructor(kind: LLMErrorKind, message: string) {
    super(message);
    this.name = "LLMError";
    this.kind = kind;
  }
}
