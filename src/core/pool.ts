// Rules for the shared question pool. Pure functions: no browser or server APIs,
// so the same code runs in the extension, the Worker and the tests.

/** Words that carry no meaning when comparing two questions. */
const STOP = new Set([
  "a", "an", "the", "of", "in", "on", "at", "to", "for", "by", "per", "is", "are", "was", "were", "be", "been",
  "do", "does", "did", "how", "many", "much", "about", "roughly", "approximately", "there", "that", "this",
  "it", "its", "and", "or", "with", "from", "over", "each", "every", "typical", "average",
]);

/** Lower-case letters and digits only, single spaces. Used to spot exact repeats. */
export function normalizePrompt(prompt: string): string {
  return prompt
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function tokens(prompt: string): Set<string> {
  return new Set(normalizePrompt(prompt).split(" ").filter((w) => w !== "" && !STOP.has(w)));
}

/** 0 (nothing shared) to 1 (same words), ignoring filler words. */
export function similarity(a: string, b: string): number {
  const ta = tokens(a);
  const tb = tokens(b);
  if (ta.size === 0 || tb.size === 0) return 0;
  let shared = 0;
  for (const w of ta) if (tb.has(w)) shared++;
  return shared / (ta.size + tb.size - shared);
}

/** Questions at or above this similarity count as the same question. */
export const DUPLICATE_THRESHOLD = 0.6;

export function isNearDuplicate(prompt: string, existing: readonly string[], threshold = DUPLICATE_THRESHOLD): boolean {
  const norm = normalizePrompt(prompt);
  return existing.some((other) => normalizePrompt(other) === norm || similarity(prompt, other) >= threshold);
}

// ---- recommend votes -----------------------------------------------------

export type Vote = 1 | -1 | 0;

export const isVote = (v: unknown): v is Vote => v === 1 || v === -1 || v === 0;

/**
 * Share of players recommending a question, nudged toward 50% when there are
 * few votes, so one early vote can't decide anything.
 */
export function quality(up: number, down: number): number {
  return (up + 2) / (up + down + 4);
}

/** Pulled out of circulation once enough players clearly dislike it. */
export function shouldHide(up: number, down: number): boolean {
  return down >= 5 && down > 2 * up;
}

/**
 * How likely a question is to be picked. Better-liked questions win more
 * often; questions with few votes get a boost so new ones still get shown.
 */
export function weight(up: number, down: number): number {
  const q = quality(up, down);
  return q * q + 0.5 / (1 + up + down);
}

export interface Votable {
  up: number;
  down: number;
}

/** Pick up to `count` different items at random, favouring higher weights. */
export function pickWeighted<T extends Votable>(items: readonly T[], count: number, rng: () => number = Math.random): T[] {
  const pool = [...items];
  const out: T[] = [];
  while (out.length < count && pool.length > 0) {
    const weights = pool.map((item) => weight(item.up, item.down));
    let roll = rng() * weights.reduce((sum, w) => sum + w, 0);
    let index = 0;
    for (; index < pool.length - 1; index++) {
      roll -= weights[index] ?? 0;
      if (roll < 0) break;
    }
    out.push(...pool.splice(index, 1));
  }
  return out;
}

/** First candidate the player hasn't seen yet. */
export function firstUnseen<T extends { id: string }>(candidates: readonly T[], seen: ReadonlySet<string>): T | undefined {
  return candidates.find((c) => !seen.has(c.id));
}
