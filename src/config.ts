/** Broad umbrella categories. The single source of truth. */
export const CATEGORIES = [
  "Everyday Life",
  "Science & Nature",
  "Money & Business",
  "Places & Cities",
  "Tech & Internet",
  "Food & Drink",
] as const;

export type Category = (typeof CATEGORIES)[number];

export const DISCLAIMER = "Built for fun. Treat every answer as a good estimate, not a fact!";

/** Groq settings. Change the model here; nothing else needs to know. Check the name against your Groq account's model list. */
export const GROQ = {
  modelId: "openai/gpt-oss-20b",
} as const;

/**
 * Hosted key (optional). If a player has not pasted their own Groq key, AI
 * questions go through this proxy, which holds a key for everyone. Leave it
 * empty to turn that off. Set it to the Worker's address once deployed (see
 * proxy/README.md), for example "https://guesstimate-proxy.your-name.workers.dev".
 */
export const PROXY: { readonly url: string } = {
  url: "https://guesstimate-proxy.guesstimate.workers.dev",
};

export const AI = {
  /** Validated AI questions kept ready per category set. */
  bufferTarget: 3,
  /** Chance that a question comes from the shared pool, when it has one, instead of a fresh one. */
  poolReuseRate: 0.6,
  /** How many recent prompts go into the "avoid" list. */
  avoidLimit: 10,
  /** Retries after the first attempt before a question is discarded. */
  maxRetries: 2,
  /** Pause after a failed refill so we never hammer the API. */
  cooldownMs: 60_000,
  /** How long an error stays "recent" enough to explain a fallback. */
  errorFreshMs: 5 * 60_000,
} as const;

/** Game and validation limits. Pure numbers, shared by core and UI. */
export const LIMITS = {
  /** Player range rule: high / low must be <= this. */
  maxRangeRatio: 10,
  hintCount: 3,
  minAssumptions: 2,
  maxAssumptions: 8,
  /** Plausible bounds for a single assumption value. */
  valueMin: 1e-9,
  valueMax: 1e13,
  /** Plausible bounds for the computed reference answer. */
  referenceMin: 1e-6,
  referenceMax: 1e15,
  maxPromptLength: 300,
  maxHintLength: 300,
  maxWhyLength: 200,
} as const;
