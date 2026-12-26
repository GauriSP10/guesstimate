import type { Category } from "../config";
import type { Question } from "./types";

/** Stable key for a set of categories and custom topics (order and capitals do not matter). */
export function categorySetKey(categories: readonly Category[], topics: readonly string[] = []): string {
  const key = [...categories].sort().join("|");
  if (topics.length === 0) return key;
  return `${key}#${topics.map((t) => t.toLowerCase()).sort().join("|")}`;
}

/**
 * Pick a bank question in the chosen categories, preferring ones not asked yet.
 * When everything has been asked, repeat but avoid the one just asked.
 */
export function pickBankQuestion(
  bank: readonly Question[],
  categories: readonly Category[],
  askedIds: readonly string[],
  rng: () => number = Math.random,
): Question | null {
  const inCategories = bank.filter((q) => categories.includes(q.category));
  if (inCategories.length === 0) return null;

  const fresh = inCategories.filter((q) => !askedIds.includes(q.id));
  const last = askedIds[askedIds.length - 1];
  const notLast = inCategories.filter((q) => q.id !== last);
  const pool = fresh.length > 0 ? fresh : notLast.length > 0 ? notLast : inCategories;
  return pool[Math.floor(rng() * pool.length)] ?? null;
}
