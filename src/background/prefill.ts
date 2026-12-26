import { AI, CATEGORIES, PROXY, type Category } from "../config";
import { categorySetKey } from "../core/pick";
import { firstUnseen } from "../core/pool";
import type { Question } from "../core/types";
import { validateQuestion } from "../core/validate";
import { generateValidatedQuestion } from "../llm/generate";
import { GroqProvider } from "../llm/groq";
import { PoolClient } from "../llm/pool-client";
import type { AiFailReason, QuestionResponse, StatusResponse } from "../messages";
import {
  addSeen,
  getAiStatus,
  getApiKey,
  hasAiAccess,
  getBuffer,
  getRecentPrompts,
  getSeen,
  setAiStatus,
  setBuffer,
  setRecentPrompts,
} from "../storage/store";

const filling = new Map<string, Promise<void>>();
const pool = new PoolClient({ url: PROXY.url });

/** Keep only well-formed categories (messages come from outside this module). */
export function cleanCategories(input: unknown): Category[] {
  if (!Array.isArray(input)) return [];
  return CATEGORIES.filter((c) => input.includes(c));
}

/** Buffered questions are re-validated on the way out, in case storage was edited. */
async function readBuffer(setKey: string): Promise<Question[]> {
  const raw = await getBuffer(setKey);
  return raw.flatMap((entry) => {
    const r = validateQuestion(entry);
    return r.ok && r.value.question.source === "ai" ? [r.value.question] : [];
  });
}

async function recordError(reason: AiFailReason, message: string): Promise<void> {
  const now = Date.now();
  await setAiStatus({ lastError: { reason, message, at: now }, cooldownUntil: now + AI.cooldownMs });
}

async function runFill(categories: Category[], topics: string[], setKey: string): Promise<void> {
  if (!(await hasAiAccess(PROXY.url))) return;
  const provider = new GroqProvider({ getKey: getApiKey, proxyUrl: PROXY.url });
  // Questions made with the shared key are offered to the shared pool; a player's own key stays private.
  const share = (await getApiKey()) === undefined;

  for (;;) {
    const buffer = await readBuffer(setKey);
    if (buffer.length >= AI.bufferTarget) return;

    const status = await getAiStatus();
    if (status.cooldownUntil && status.cooldownUntil > Date.now()) return;

    const recent = await getRecentPrompts();
    const avoid = [...recent, ...buffer.map((q) => q.prompt)].slice(-AI.avoidLimit);
    const outcome = await generateValidatedQuestion(provider, categories, avoid, AI.maxRetries, topics);

    if (outcome.ok) {
      await setBuffer(setKey, [...buffer, outcome.question]);
      if (share) void pool.submit(outcome.question);
      await setRecentPrompts([...recent, outcome.question.prompt].slice(-AI.avoidLimit));
      await setAiStatus({});
      continue;
    }
    if (outcome.error) {
      await recordError(outcome.error.kind === "bad_response" ? "error" : outcome.error.kind, outcome.error.message);
    } else {
      await recordError("error", "The AI's questions did not pass the checks, so they were discarded.");
    }
    return; // stop this round; the cooldown stops us from hammering the API
  }
}

/** Top the buffer up in the background. Safe to call repeatedly. */
export function startFill(categories: Category[], topics: string[] = []): Promise<void> {
  const setKey = categorySetKey(categories, topics);
  const running = filling.get(setKey);
  if (running) return running;
  const task = runFill(categories, topics, setKey)
    .catch(() => recordError("error", "Unexpected problem while preparing AI questions."))
    .finally(() => filling.delete(setKey));
  filling.set(setKey, task);
  return task;
}

/** A well-liked question from other players that this player has not seen yet, if there is one. */
async function takeFromPool(categories: Category[]): Promise<Question | undefined> {
  if (!pool.enabled) return undefined;
  const question = firstUnseen(await pool.candidates(categories), await getSeen());
  if (!question) return undefined;
  await addSeen(question.id);
  const recent = await getRecentPrompts();
  await setRecentPrompts([...recent, question.prompt].slice(-AI.avoidLimit)); // so new questions steer away from it
  return question;
}

export async function takeQuestion(categories: Category[], topics: string[] = []): Promise<QuestionResponse> {
  if (categories.length === 0 && topics.length === 0) return { ok: false, reason: "error", message: "No categories chosen." };
  if (!(await hasAiAccess(PROXY.url))) return { ok: false, reason: "no_key", message: "No Groq key saved." };

  // Often reuse a question other players liked: instant, and it saves fresh generations.
  // The pool only has the six categories, so with custom topics chosen it is used less often.
  const poolShare = categories.length / (categories.length + topics.length);
  if (categories.length > 0 && Math.random() < AI.poolReuseRate * poolShare) {
    const pooled = await takeFromPool(categories);
    if (pooled) {
      void startFill(categories, topics);
      return { ok: true, question: pooled };
    }
  }

  const setKey = categorySetKey(categories, topics);
  const buffer = await readBuffer(setKey);
  const [next, ...rest] = buffer;
  await setBuffer(setKey, rest);
  void startFill(categories, topics); // refill without making the player wait

  if (next) {
    await addSeen(next.id); // never served back to the player who made it
    return { ok: true, question: next };
  }

  // Nothing ready of our own: the pool is better than falling back to a built-in question.
  const pooled = categories.length > 0 ? await takeFromPool(categories) : undefined;
  if (pooled) return { ok: true, question: pooled };

  const { lastError } = await getAiStatus();
  if (lastError && Date.now() - lastError.at < AI.errorFreshMs) {
    return { ok: false, reason: lastError.reason, message: lastError.message };
  }
  return { ok: false, reason: "empty", message: "No AI question is ready yet." };
}

export async function getStatus(categories: Category[], topics: string[] = []): Promise<StatusResponse> {
  const setKey = categorySetKey(categories, topics);
  const { lastError } = await getAiStatus();
  const status: StatusResponse = {
    hasKey: await hasAiAccess(PROXY.url),
    buffered: categories.length > 0 || topics.length > 0 ? (await readBuffer(setKey)).length : 0,
    target: AI.bufferTarget,
    filling: filling.has(setKey),
  };
  if (lastError) status.lastError = lastError;
  return status;
}
