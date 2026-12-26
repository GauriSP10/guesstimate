import { describe, expect, it, vi } from "vitest";
import type { Category } from "../src/config";
import { PoolClient } from "../src/llm/pool-client";
import { pianoTuners } from "./fixtures";

const CATS: Category[] = ["Places & Cities"];
const aiQuestion = { ...pianoTuners, id: "ai-1", source: "ai", modelId: "m", promptVersion: "v1" };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const make = (fetchImpl: unknown, url = "https://p.example/") =>
  new PoolClient({ url, fetchImpl: fetchImpl as typeof fetch });

describe("PoolClient.candidates", () => {
  it("asks the proxy for the chosen categories and returns the valid questions", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply({ questions: [aiQuestion] }));
    const out = await make(fetchImpl).candidates(CATS);
    expect(out.map((q) => q.id)).toEqual(["ai-1"]);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://p.example/pool/next");
    expect(JSON.parse(init.body as string)).toEqual({ categories: CATS });
    expect(Object.keys(init.headers as Record<string, string>)).toEqual(["Content-Type"]); // nothing identifying
  });

  it("drops anything that fails our own checks", async () => {
    const bad = [
      { ...aiQuestion, id: "a", hints: ["one"] },
      { ...aiQuestion, id: "b", targetUnit: "pianos" },
      { ...aiQuestion, id: "c", source: "bank" },
      { ...aiQuestion, id: "d", category: "Food & Drink" }, // not a category the player picked
      "junk",
      null,
    ];
    const out = await make(vi.fn().mockResolvedValue(reply({ questions: [...bad, aiQuestion] }))).candidates(CATS);
    expect(out.map((q) => q.id)).toEqual(["ai-1"]);
  });

  it("returns nothing, quietly, when the proxy is down, slow, or answers badly", async () => {
    expect(await make(vi.fn().mockRejectedValue(new Error("offline"))).candidates(CATS)).toEqual([]);
    expect(await make(vi.fn().mockResolvedValue(reply({ error: "no" }, 429))).candidates(CATS)).toEqual([]);
    expect(await make(vi.fn().mockResolvedValue(new Response("not json"))).candidates(CATS)).toEqual([]);
    expect(await make(vi.fn().mockResolvedValue(reply({ questions: "nope" }))).candidates(CATS)).toEqual([]);
  });

  it("does nothing, and makes no request, with no proxy address", async () => {
    const fetchImpl = vi.fn();
    const pool = make(fetchImpl, "");
    expect(pool.enabled).toBe(false);
    expect(await pool.candidates(CATS)).toEqual([]);
    await pool.submit(pianoTuners);
    await pool.vote("x", 1, 0);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("PoolClient.submit and vote", () => {
  it("posts the question, and the vote with what it replaces", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(reply({ ok: true }));
    const pool = make(fetchImpl);
    await pool.submit(aiQuestion as never);
    await pool.vote("ai-1", -1, 1);
    const calls = fetchImpl.mock.calls as [string, RequestInit][];
    const [addUrl, addInit] = calls[0] as [string, RequestInit];
    const [voteUrl, voteInit] = calls[1] as [string, RequestInit];
    expect(addUrl).toBe("https://p.example/pool/add");
    expect(JSON.parse(addInit.body as string).question.id).toBe("ai-1");
    expect(voteUrl).toBe("https://p.example/pool/vote");
    expect(JSON.parse(voteInit.body as string)).toEqual({ id: "ai-1", vote: -1, previous: 1 });
  });

  it("never throws, even if the network fails", async () => {
    const pool = make(vi.fn().mockRejectedValue(new Error("offline")));
    await expect(pool.submit(aiQuestion as never)).resolves.toBeUndefined();
    await expect(pool.vote("a", 1, 0)).resolves.toBeUndefined();
  });
});
