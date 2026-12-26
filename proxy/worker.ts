import { CATEGORIES } from "../src/config";
import { isVote, isNearDuplicate, normalizePrompt, pickWeighted } from "../src/core/pool";
import { validateQuestion } from "../src/core/validate";
import { GROQ_ENDPOINT, buildGroqRequest } from "../src/llm/groq-request";
import { applyVote, countInCategory, hit, insertQuestion, purgeCounters, recentPrompts, sample, type D1Database } from "./db";

// Guesstimate hosted proxy (Cloudflare Worker).
//
//   POST /generate    asks Groq for a new question, using the secret API key
//   POST /pool/next   hands out a few well-liked questions other players already have
//   POST /pool/add    adds a question to the shared pool, after checking it again here
//   POST /pool/vote   records a player's anonymous "recommend" (or not)
//
// The key lives only in Cloudflare (a secret), never in the extension or this
// repo. The pool holds question text and recommend counts only: no accounts, no
// player identifiers. Request counters are kept per network address for rate
// limiting and expire within the hour.
//
// It is deliberately NOT an open relay. It will only:
//   - answer requests from our extension (Origin check),
//   - accept the exact request shapes the game uses (everything else is dropped),
//   - stay under per-visitor hourly limits and a global daily Groq limit.
// The Origin check stops other websites from using the key from a browser. It
// cannot stop a determined script that fakes the header, which is why the
// limits exist: they cap the worst case.

export interface Env {
  /** Secret: the Groq API key. Set with `wrangler secret put GROQ_API_KEY`. */
  GROQ_API_KEY?: string;
  /** Origins allowed to call us: chrome-extension://<extension id>. Several can be listed, separated by commas (for example your test copy and the store version). */
  ALLOWED_ORIGIN?: string;
  /** Groq model used for every request (the extension cannot choose). */
  MODEL?: string;
  /** Database for the pool and the rate-limit counters. */
  DB?: D1Database;
  PER_IP_PER_HOUR?: string;
  DAILY_LIMIT?: string;
  POOL_CAP_PER_CATEGORY?: string;
}

const MAX_BODY_CHARS = 8_000;
const MAX_PROMPT_CHARS = 4_000;
const DEFAULT_PER_IP_PER_HOUR = 30;
const DEFAULT_DAILY_LIMIT = 400;
const DEFAULT_POOL_CAP = 300;

/** Hourly limits per visitor for the cheap pool routes (no Groq cost). */
const POOL_READS_PER_HOUR = 300;
const POOL_ADDS_PER_HOUR = 30;
const VOTES_PER_HOUR = 200;
/** How many candidates /pool/next returns, and how many it picks them from. */
const CANDIDATES_RETURNED = 5;
const CANDIDATES_SAMPLED = 40;
/** How many recent prompts in a category a new question is compared with. */
const DUPLICATE_WINDOW = 300;

/** The provider sometimes answers 5xx ("overloaded") or stalls; these are worth another try. */
const RETRY_STATUSES = new Set([500, 502, 503, 504]);
const ATTEMPTS = 3;
const ATTEMPT_TIMEOUT_MS = 20_000;
const BACKOFF_MS = [600, 1_500];

type Deps = { fetchImpl?: typeof fetch; now?: () => number; sleep?: (ms: number) => Promise<void>; rng?: () => number };
type Cors = Record<string, string>;

function json(body: unknown, status: number, headers: Cors): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, "Content-Type": "application/json" } });
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Check the /generate request is what the game sends: { prompt, schema }.
 * Returns null if not. Anything extra is ignored, so the key cannot be used
 * for general chat.
 */
export function sanitizeBody(input: unknown): { prompt: string; schema: Record<string, unknown> } | null {
  if (!isObject(input)) return null;
  const { prompt, schema } = input;
  if (typeof prompt !== "string" || prompt.length === 0 || prompt.length > MAX_PROMPT_CHARS) return null;
  if (!isObject(schema)) return null;
  return { prompt, schema };
}

const intOr = (value: string | undefined, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : fallback;
};

interface Context {
  env: Env & { DB: D1Database };
  cors: Cors;
  ip: string;
  now: number;
  deps: Deps;
  body: unknown;
}

/** Count a request against this visitor's hourly allowance for `route`. */
const allowVisitor = (c: Context, route: string, limit: number): Promise<boolean> =>
  hit(c.env.DB, `${route}:${c.ip}:${Math.floor(c.now / 3_600_000)}`, limit, 3_700, c.now);

// ---- /generate -----------------------------------------------------------

async function generate(c: Context): Promise<Response> {
  const { env, cors, deps } = c;
  if (!env.GROQ_API_KEY) return json({ error: "The proxy is not set up yet." }, 500, {});
  const doFetch = deps.fetchImpl ?? ((...args: Parameters<typeof fetch>) => fetch(...args));
  const sleep = deps.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  const clean = sanitizeBody(c.body);
  if (!clean) return json({ error: "Unexpected request shape." }, 400, cors);

  // Limits: per visitor per hour, and everyone together per day.
  if (!(await allowVisitor(c, "gen", intOr(env.PER_IP_PER_HOUR, DEFAULT_PER_IP_PER_HOUR)))) {
    return json({ error: "Too many requests. Try again later." }, 429, cors);
  }
  const day = new Date(c.now).toISOString().slice(0, 10);
  if (!(await hit(env.DB, `day:${day}`, intOr(env.DAILY_LIMIT, DEFAULT_DAILY_LIMIT), 90_000, c.now))) {
    return json({ error: "The daily limit has been reached. Try again tomorrow." }, 429, cors);
  }
  if ((deps.rng ?? Math.random)() < 0.02) await purgeCounters(env.DB, c.now); // tidy up expired counters now and then

  // Ask Groq, trying again a couple of times if it is overloaded or stalls.
  const model = env.MODEL ?? "openai/gpt-oss-20b";
  const payload = JSON.stringify(buildGroqRequest(clean.prompt, clean.schema, model));
  let upstream: Response | undefined;
  for (let attempt = 0; attempt < ATTEMPTS; attempt++) {
    if (attempt > 0) await sleep(BACKOFF_MS[attempt - 1] ?? 1_500);
    try {
      upstream = await doFetch(GROQ_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${env.GROQ_API_KEY}` },
        body: payload,
        signal: AbortSignal.timeout(ATTEMPT_TIMEOUT_MS),
      });
    } catch {
      upstream = undefined; // stalled or unreachable: try again
      continue;
    }
    if (!RETRY_STATUSES.has(upstream.status)) break;
  }
  if (!upstream) return json({ error: "Could not reach the AI service." }, 502, cors);

  if (upstream.ok) {
    let content: unknown;
    try {
      const data = (await upstream.json()) as { choices?: { message?: { content?: unknown } }[] };
      content = data.choices?.[0]?.message?.content;
    } catch {
      content = undefined;
    }
    if (typeof content !== "string") return json({ error: "The AI service returned no answer.", upstream: 200 }, 502, cors);
    // Hand back only the answer text and model name.
    return json({ choices: [{ message: { content } }], model }, 200, cors);
  }

  // Never pass the provider's error text (or auth problems with OUR key) on to players.
  // Only its status NUMBER is passed on, so a problem can be diagnosed.
  console.log(`groq replied ${upstream.status}`);
  const info = { upstream: upstream.status };
  if (upstream.status === 429) return json({ error: "The AI service is busy. Try again shortly.", ...info }, 429, cors);
  if (upstream.status === 400) return json({ error: "The AI service rejected the request.", ...info }, 400, cors);
  return json({ error: "The AI service is unavailable.", ...info }, 502, cors);
}

// ---- /pool/* -------------------------------------------------------------

const knownCategory = (v: unknown): v is (typeof CATEGORIES)[number] => typeof v === "string" && (CATEGORIES as readonly string[]).includes(v);

async function poolNext(c: Context): Promise<Response> {
  const asked = isObject(c.body) && Array.isArray(c.body["categories"]) ? c.body["categories"] : [];
  const categories = CATEGORIES.filter((cat) => asked.includes(cat));
  if (categories.length === 0) return json({ error: "Unexpected request shape." }, 400, c.cors);
  if (!(await allowVisitor(c, "next", POOL_READS_PER_HOUR))) return json({ error: "Too many requests. Try again later." }, 429, c.cors);

  const rows = await sample(c.env.DB, categories, CANDIDATES_SAMPLED);
  const picked = pickWeighted(rows, CANDIDATES_RETURNED, c.deps.rng ?? Math.random);
  const questions = picked.flatMap((row) => {
    try {
      return [JSON.parse(row.body) as unknown];
    } catch {
      return [];
    }
  });
  return json({ questions }, 200, c.cors);
}

async function poolAdd(c: Context): Promise<Response> {
  const raw = isObject(c.body) ? c.body["question"] : undefined;
  // Never trust the sender: run the same checks the game runs, here, before anything is stored.
  const result = validateQuestion(raw);
  if (!result.ok) return json({ error: "That question did not pass the checks." }, 400, c.cors);
  const question = result.value.question;
  // Questions about a player's custom topic are personal and never go in the shared pool.
  if (question.source !== "ai" || question.topic !== undefined || !knownCategory(question.category)) {
    return json({ error: "That question did not pass the checks." }, 400, c.cors);
  }
  if (!(await allowVisitor(c, "add", POOL_ADDS_PER_HOUR))) return json({ error: "Too many requests. Try again later." }, 429, c.cors);

  const db = c.env.DB;
  if ((await countInCategory(db, question.category)) >= intOr(c.env.POOL_CAP_PER_CATEGORY, DEFAULT_POOL_CAP)) {
    return json({ status: "full" }, 200, c.cors);
  }
  if (isNearDuplicate(question.prompt, await recentPrompts(db, question.category, DUPLICATE_WINDOW))) {
    return json({ status: "duplicate" }, 200, c.cors);
  }
  const added = await insertQuestion(
    db,
    { id: question.id, category: question.category, prompt: question.prompt, norm: normalizePrompt(question.prompt), body: JSON.stringify(question) },
    c.now,
  );
  return json({ status: added ? "added" : "duplicate" }, 200, c.cors);
}

async function poolVote(c: Context): Promise<Response> {
  const b = c.body;
  if (!isObject(b) || typeof b["id"] !== "string" || b["id"].length === 0 || b["id"].length > 100 || !isVote(b["vote"]) || !isVote(b["previous"])) {
    return json({ error: "Unexpected request shape." }, 400, c.cors);
  }
  if (!(await allowVisitor(c, "vote", VOTES_PER_HOUR))) return json({ error: "Too many requests. Try again later." }, 429, c.cors);
  // Always answers ok, even for an unknown id, so ids can't be probed.
  await applyVote(c.env.DB, b["id"], b["vote"], b["previous"]);
  return json({ ok: true }, 200, c.cors);
}

// ---- entry ---------------------------------------------------------------

const ROUTES: Record<string, (c: Context) => Promise<Response>> = {
  "/generate": generate,
  "/pool/next": poolNext,
  "/pool/add": poolAdd,
  "/pool/vote": poolVote,
};

export async function handle(request: Request, env: Env, deps: Deps = {}): Promise<Response> {
  const allowedList = (env.ALLOWED_ORIGIN ?? "").split(",").map((s) => s.trim()).filter((s) => s !== "");
  if (allowedList.length === 0 || !env.DB) return json({ error: "The proxy is not set up yet." }, 500, {});
  const origin = request.headers.get("Origin");
  if (origin === null || !allowedList.includes(origin)) return json({ error: "Not allowed." }, 403, {});
  const cors = {
    // Only ever the caller's own origin, and only if it is on the list.
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };

  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  const route = ROUTES[new URL(request.url).pathname];
  if (!route) return json({ error: "Not found." }, 404, cors);
  if (request.method !== "POST") return json({ error: "Use POST." }, 405, cors);

  const text = await request.text();
  if (text.length > MAX_BODY_CHARS) return json({ error: "Request too large." }, 413, cors);
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json({ error: "Invalid JSON." }, 400, cors);
  }

  return route({
    env: { ...env, DB: env.DB },
    cors,
    ip: request.headers.get("CF-Connecting-IP") ?? "unknown",
    now: (deps.now ?? Date.now)(),
    deps,
    body,
  });
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handle(request, env),
};
