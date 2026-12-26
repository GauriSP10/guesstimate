import { LIMITS, type Category } from "../config";
import { evaluateChain } from "./evaluate";
import { checkRange, isPass, type Range } from "./scoring";
import type { Question } from "./types";

export interface SessionEntry {
  questionId: string;
  prompt: string;
  category: Category;
  targetUnit: string;
  source: "bank" | "ai";
  range: Range;
  reference: number;
  pass: boolean;
  hintsUsed: number;
  /** The whole question, so the summary can reopen its details. Missing in sessions saved by older versions. */
  question?: Question;
}

export interface CurrentQuestion {
  question: Question;
  hintsRevealed: number;
  /** What the player has typed so far, kept so a closed popup loses nothing. */
  draft?: { low: string; high: string };
  answer?: { range: Range; reference: number; pass: boolean };
}

/** Everything needed to restore the game after the popup closes. */
export interface Session {
  startedAt: number;
  categories: Category[];
  /** Custom topics chosen for this game (AI questions only). */
  topics?: string[];
  useAi: boolean;
  entries: SessionEntry[];
  current: CurrentQuestion | null;
  ended: boolean;
  /** Small one-line notice, e.g. why a built-in question was used. */
  notice?: string;
}

export type Phase = "playing" | "result" | "summary";

export function startSession(categories: Category[], useAi: boolean, now: number, topics: string[] = []): Session {
  const session: Session = { startedAt: now, categories, useAi, entries: [], current: null, ended: false };
  if (topics.length > 0) session.topics = topics;
  return session;
}

export function phaseOf(s: Session): Phase {
  if (s.ended) return "summary";
  return s.current?.answer ? "result" : "playing";
}

export function beginQuestion(s: Session, question: Question, notice?: string): Session {
  const next: Session = { ...s, current: { question, hintsRevealed: 0 } };
  if (notice) next.notice = notice;
  else delete next.notice;
  return next;
}

export function setDraft(s: Session, low: string, high: string): Session {
  if (!s.current || s.current.answer) return s;
  return { ...s, current: { ...s.current, draft: { low, high } } };
}

/** Reveal the next hint (at most 3). Hints never change pass/fail. */
export function revealHint(s: Session): Session {
  const cur = s.current;
  if (!cur || cur.answer || s.ended || cur.hintsRevealed >= LIMITS.hintCount) return s;
  return { ...s, current: { ...cur, hintsRevealed: cur.hintsRevealed + 1 } };
}

/**
 * Score an attempt. The reference is computed here from the assumption chain;
 * pass/fail is plain math. An invalid range is ignored (not an attempt).
 */
export function submitAnswer(s: Session, range: Range): Session {
  const cur = s.current;
  if (!cur || cur.answer || s.ended) return s;
  if (!checkRange(range.low, range.high).ok) return s;

  const reference = evaluateChain(cur.question.assumptions).reference;
  const pass = isPass(range, reference);
  const entry: SessionEntry = {
    questionId: cur.question.id,
    prompt: cur.question.prompt,
    category: cur.question.category,
    targetUnit: cur.question.targetUnit,
    source: cur.question.source,
    range,
    reference,
    pass,
    hintsUsed: cur.hintsRevealed,
    question: cur.question,
  };
  const { draft: _draft, ...rest } = cur;
  void _draft;
  return { ...s, entries: [...s.entries, entry], current: { ...rest, answer: { range, reference, pass } } };
}

export function endSession(s: Session): Session {
  return { ...s, ended: true };
}

export interface Summary {
  total: number;
  passed: number;
  hintsUsed: number;
  text: string;
}

export function summarize(s: Session): Summary {
  const total = s.entries.length;
  const passed = s.entries.filter((e) => e.pass).length;
  const hintsUsed = s.entries.reduce((sum, e) => sum + e.hintsUsed, 0);
  const text = `${passed} of ${total} passed, ${hintsUsed} ${hintsUsed === 1 ? "hint" : "hints"} used`;
  return { total, passed, hintsUsed, text };
}

/** Light shape check for a session read back from storage. */
export function isSession(value: unknown): value is Session {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return Array.isArray(v["entries"]) && Array.isArray(v["categories"]) && typeof v["ended"] === "boolean";
}
