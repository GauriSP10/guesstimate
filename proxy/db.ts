// Database access for the proxy (Cloudflare D1). Small and explicit: every
// statement is a fixed string with bound values, never built from user input.

export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = unknown>(): Promise<T | null>;
  all<T = unknown>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface D1Database {
  prepare(sql: string): D1Statement;
}

/**
 * Count one request against `key` and say whether it is still within `limit`.
 * One atomic statement, so two requests at once can't both slip under the limit.
 */
export async function hit(db: D1Database, key: string, limit: number, ttlSeconds: number, nowMs: number): Promise<boolean> {
  const expires = nowMs + ttlSeconds * 1000;
  const row = await db
    .prepare(
      `INSERT INTO counters (key, n, expires) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET
         n = CASE WHEN counters.expires <= ? THEN 1 ELSE counters.n + 1 END,
         expires = CASE WHEN counters.expires <= ? THEN ? ELSE counters.expires END
       RETURNING n`,
    )
    .bind(key, expires, nowMs, nowMs, expires)
    .first<{ n: number }>();
  return (row?.n ?? Infinity) <= limit;
}

export async function purgeCounters(db: D1Database, nowMs: number): Promise<void> {
  await db.prepare("DELETE FROM counters WHERE expires <= ?").bind(nowMs).run();
}

export interface PoolRow {
  id: string;
  body: string;
  up: number;
  down: number;
}

/** A random sample of visible questions in the given categories. */
export async function sample(db: D1Database, categories: readonly string[], limit: number): Promise<PoolRow[]> {
  if (categories.length === 0) return [];
  const marks = categories.map(() => "?").join(", ");
  const { results } = await db
    .prepare(`SELECT id, body, up, down FROM questions WHERE hidden = 0 AND category IN (${marks}) ORDER BY RANDOM() LIMIT ?`)
    .bind(...categories, limit)
    .all<PoolRow>();
  return results;
}

export async function recentPrompts(db: D1Database, category: string, limit: number): Promise<string[]> {
  const { results } = await db
    .prepare("SELECT prompt FROM questions WHERE category = ? ORDER BY created DESC LIMIT ?")
    .bind(category, limit)
    .all<{ prompt: string }>();
  return results.map((r) => r.prompt);
}

export async function countInCategory(db: D1Database, category: string): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM questions WHERE category = ?").bind(category).first<{ n: number }>();
  return row?.n ?? 0;
}

export interface NewQuestion {
  id: string;
  category: string;
  prompt: string;
  norm: string;
  body: string;
}

/** False if a question with the same id or the same normalized prompt is already there. */
export async function insertQuestion(db: D1Database, q: NewQuestion, nowMs: number): Promise<boolean> {
  const row = await db
    .prepare(
      `INSERT INTO questions (id, category, prompt, norm, body, created) VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT DO NOTHING RETURNING id`,
    )
    .bind(q.id, q.category, q.prompt, q.norm, q.body, nowMs)
    .first<{ id: string }>();
  return row !== null;
}

/**
 * Move one player's recommend from `previous` to `vote` (each 1, -1 or 0 for
 * none), then hide the question if enough players dislike it. Counts never go
 * below zero.
 */
export async function applyVote(db: D1Database, id: string, vote: number, previous: number): Promise<void> {
  const upChange = Number(vote === 1) - Number(previous === 1);
  const downChange = Number(vote === -1) - Number(previous === -1);
  if (upChange === 0 && downChange === 0) return;
  await db
    .prepare(
      `UPDATE questions SET
         up = MAX(0, up + ?),
         down = MAX(0, down + ?),
         hidden = CASE WHEN MAX(0, down + ?) >= 5 AND MAX(0, down + ?) > 2 * MAX(0, up + ?) THEN 1 ELSE 0 END
       WHERE id = ?`,
    )
    .bind(upChange, downChange, downChange, downChange, upChange, id)
    .run();
}
