import { describe, expect, it } from "vitest";
import { shouldHide } from "../src/core/pool";
import { applyVote } from "../proxy/db";
import { handle, type Env } from "../proxy/worker";
import { pianoTuners } from "./fixtures";
import { fakeD1, type FakeD1 } from "./helpers/d1";

const ORIGIN = "chrome-extension://abcdefghijklmnopabcdefghijklmnop";

const aiQuestion = (over: Record<string, unknown> = {}) => ({
  ...pianoTuners,
  id: "ai-1",
  source: "ai",
  modelId: "test-model",
  promptVersion: "v1",
  ...over,
});

function setup(over: Partial<Env> = {}) {
  const db = fakeD1();
  const env: Env = { GROQ_API_KEY: "SECRET", ALLOWED_ORIGIN: ORIGIN, DB: db, ...over };
  const call = async (path: string, body: unknown, init: { ip?: string; now?: number; rng?: () => number } = {}) => {
    const request = new Request(`https://proxy.example${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: ORIGIN, "CF-Connecting-IP": init.ip ?? "1.2.3.4" },
      body: JSON.stringify(body),
    });
    const res = await handle(request, env, { now: () => init.now ?? 1_000_000, ...(init.rng ? { rng: init.rng } : {}) });
    return { status: res.status, body: (await res.json()) as Record<string, unknown> };
  };
  return { db, env, call };
}

const add = (call: ReturnType<typeof setup>["call"], question: unknown, init = {}) => call("/pool/add", { question }, init);
const rowOf = (db: FakeD1, id: string) => db.raw.prepare("SELECT * FROM questions WHERE id = ?").get(id) as Record<string, number | string> | undefined;

describe("pool: adding questions", () => {
  it("stores a valid AI question", async () => {
    const { call, db } = setup();
    expect((await add(call, aiQuestion())).body).toEqual({ status: "added" });
    expect(rowOf(db, "ai-1")?.["category"]).toBe("Places & Cities");
  });

  it("checks the question again on the server and refuses bad ones", async () => {
    const { call, db } = setup();
    const bad = [
      aiQuestion({ hints: ["only one"] }), // wrong number of hints
      aiQuestion({ targetUnit: "pianos" }), // units don't add up
      aiQuestion({ source: "bank" }), // only AI questions go in the pool
      aiQuestion({ category: "Made Up" }),
      { hello: "world" },
      null,
    ];
    for (const q of bad) expect((await add(call, q)).status).toBe(400);
    expect(db.raw.prepare("SELECT COUNT(*) AS n FROM questions").get()).toMatchObject({ n: 0 });
  });

  it("does not store anything the sender adds on top", async () => {
    const { call, db } = setup();
    await add(call, aiQuestion({ extra: "<script>alert(1)</script>", reference: 999999 }));
    const body = String(rowOf(db, "ai-1")?.["body"]);
    expect(body).not.toContain("script");
    expect(body).not.toContain("999999");
  });

  it("refuses repeats: the same id, the same words, and reworded copies", async () => {
    const { call } = setup();
    await add(call, aiQuestion());
    expect((await add(call, aiQuestion())).body).toEqual({ status: "duplicate" });
    expect((await add(call, aiQuestion({ id: "ai-2" }))).body).toEqual({ status: "duplicate" });
    const reworded = aiQuestion({ id: "ai-3", prompt: "How many piano tuners are there in a city of 2.7 million people?" });
    expect((await add(call, reworded)).body).toEqual({ status: "duplicate" });
  });

  it("keeps a different question", async () => {
    const { call } = setup();
    await add(call, aiQuestion());
    const other = aiQuestion({ id: "ai-9", prompt: "How many slices of toast does a small town eat in a week?" });
    expect((await add(call, other)).body).toEqual({ status: "added" });
  });

  it("stops at the per-category cap", async () => {
    const { call } = setup({ POOL_CAP_PER_CATEGORY: "1" });
    await add(call, aiQuestion());
    const other = aiQuestion({ id: "ai-9", prompt: "How many slices of toast does a small town eat in a week?" });
    expect((await add(call, other)).body).toEqual({ status: "full" });
  });

  it("limits how many each visitor can add per hour", async () => {
    const { call } = setup();
    let last = 0;
    for (let i = 0; i < 31; i++) last = (await add(call, aiQuestion({ id: `x-${i}`, prompt: `Question number ${i} about unique topic ${i}x?` }), { ip: "9.9.9.9" })).status;
    expect(last).toBe(429);
    expect((await add(call, aiQuestion({ id: "other-visitor" }), { ip: "8.8.8.8" })).status).toBe(200);
  });
});

describe("pool: handing out questions", () => {
  it("returns pool questions in the asked categories", async () => {
    const { call } = setup();
    await add(call, aiQuestion());
    const res = await call("/pool/next", { categories: ["Places & Cities"] });
    expect(res.status).toBe(200);
    const questions = res.body["questions"] as { id: string }[];
    expect(questions.map((q) => q.id)).toEqual(["ai-1"]);
  });

  it("returns nothing for other categories or an empty pool", async () => {
    const { call } = setup();
    expect((await call("/pool/next", { categories: ["Food & Drink"] })).body).toEqual({ questions: [] });
    await add(call, aiQuestion());
    expect((await call("/pool/next", { categories: ["Food & Drink"] })).body).toEqual({ questions: [] });
  });

  it("ignores unknown categories, and refuses a request with none valid", async () => {
    const { call } = setup();
    expect((await call("/pool/next", { categories: ["Nope"] })).status).toBe(400);
    expect((await call("/pool/next", { categories: "Places & Cities" })).status).toBe(400);
    expect((await call("/pool/next", {})).status).toBe(400);
  });

  it("returns at most five, all different", async () => {
    const { call } = setup();
    const prompts = [
      "How many slices of toast does a small town eat in a week?",
      "How many umbrellas are open across a rainy capital at noon?",
      "How many bicycles are locked up outside a big university?",
      "How many lightbulbs burn out in a stadium each season?",
      "How many teapots are brewing in a country at four o'clock?",
      "How many marbles would fill a swimming pool?",
    ];
    for (const [i, prompt] of prompts.entries()) await add(call, aiQuestion({ id: `ai-${i}`, prompt }));
    const questions = ((await call("/pool/next", { categories: ["Places & Cities"] })).body["questions"] as { id: string }[]).map((q) => q.id);
    expect(questions).toHaveLength(5);
    expect(new Set(questions).size).toBe(5);
  });

  it("never hands out a question that was hidden", async () => {
    const { call, db } = setup();
    await add(call, aiQuestion());
    db.raw.prepare("UPDATE questions SET hidden = 1").run();
    expect((await call("/pool/next", { categories: ["Places & Cities"] })).body).toEqual({ questions: [] });
  });
});

describe("pool: recommend votes", () => {
  const counts = (db: FakeD1) => {
    const r = rowOf(db, "ai-1");
    return { up: r?.["up"], down: r?.["down"], hidden: r?.["hidden"] };
  };

  it("counts a recommend, changes it, and takes it back", async () => {
    const { call, db } = setup();
    await add(call, aiQuestion());
    await call("/pool/vote", { id: "ai-1", vote: 1, previous: 0 });
    expect(counts(db)).toEqual({ up: 1, down: 0, hidden: 0 });
    await call("/pool/vote", { id: "ai-1", vote: -1, previous: 1 }); // changed their mind
    expect(counts(db)).toEqual({ up: 0, down: 1, hidden: 0 });
    await call("/pool/vote", { id: "ai-1", vote: 0, previous: -1 }); // took it back
    expect(counts(db)).toEqual({ up: 0, down: 0, hidden: 0 });
  });

  it("never lets a count go below zero", async () => {
    const { call, db } = setup();
    await add(call, aiQuestion());
    await call("/pool/vote", { id: "ai-1", vote: 0, previous: 1 }); // takes back a vote that was never counted
    expect(counts(db)).toEqual({ up: 0, down: 0, hidden: 0 });
  });

  it("hides a question once enough players dislike it, and brings it back if opinion turns", async () => {
    const { call, db } = setup();
    await add(call, aiQuestion());
    for (let i = 0; i < 5; i++) await call("/pool/vote", { id: "ai-1", vote: -1, previous: 0 });
    expect(counts(db)).toEqual({ up: 0, down: 5, hidden: 1 });
    for (let i = 0; i < 3; i++) await call("/pool/vote", { id: "ai-1", vote: 1, previous: 0 });
    expect(counts(db)).toEqual({ up: 3, down: 5, hidden: 0 }); // 5 is not more than twice 3
  });

  it("the database rule matches the shared hiding rule", async () => {
    const { call, db } = setup();
    await add(call, aiQuestion());
    for (let up = 0; up <= 12; up++) {
      for (let down = 0; down <= 12; down++) {
        db.raw.prepare("UPDATE questions SET up = ?, down = ?, hidden = 0").run(up, down);
        await applyVote(db, "ai-1", -1, 0); // one more dislike
        expect(rowOf(db, "ai-1")?.["hidden"] === 1).toBe(shouldHide(up, down + 1));
      }
    }
  });

  it("answers ok for an unknown id, so ids can't be probed", async () => {
    const { call } = setup();
    expect((await call("/pool/vote", { id: "nope", vote: 1, previous: 0 })).body).toEqual({ ok: true });
  });

  it("refuses malformed votes", async () => {
    const { call } = setup();
    for (const body of [{}, { id: "a", vote: 2, previous: 0 }, { id: "a", vote: 1 }, { id: "", vote: 1, previous: 0 }, { id: 5, vote: 1, previous: 0 }, { id: "x".repeat(101), vote: 1, previous: 0 }]) {
      expect((await call("/pool/vote", body)).status).toBe(400);
    }
  });
});

describe("pool: access rules apply to every route", () => {
  it("refuses other origins on the pool routes too", async () => {
    const { env } = setup();
    for (const path of ["/pool/next", "/pool/add", "/pool/vote"]) {
      const res = await handle(
        new Request(`https://proxy.example${path}`, { method: "POST", headers: { Origin: "https://evil.example" }, body: "{}" }),
        env,
      );
      expect(res.status).toBe(403);
    }
  });

  it("pool routes work without the Groq key (only /generate needs it)", async () => {
    const { call } = setup({ GROQ_API_KEY: undefined });
    expect((await add(call, aiQuestion())).status).toBe(200);
    expect((await call("/generate", { prompt: "x", schema: {} })).status).toBe(500);
  });
});
