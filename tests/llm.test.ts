import { describe, expect, it, vi } from "vitest";
import type { Category } from "../src/config";
import { GroqProvider } from "../src/llm/groq";
import { generateValidatedQuestion } from "../src/llm/generate";
import { buildPrompt, PROMPT_VERSION } from "../src/llm/prompt";
import { LLMError, type LLMProvider } from "../src/llm/provider";
import { ChromePromptApiProvider } from "../src/llm/promptApi.stub";
import { pianoTuners } from "./fixtures";

const CATS: Category[] = ["Places & Cities"];
const { id: _id, source: _source, ...modelOutput } = pianoTuners;
void _id;
void _source;
const goodRaw = { ...modelOutput, id: "ai-1", source: "ai", modelId: "m", promptVersion: PROMPT_VERSION };

function fakeProvider(results: (unknown | Error)[]): LLMProvider & { calls: number } {
  const p = {
    calls: 0,
    isAvailable: () => Promise.resolve(true),
    generateQuestion: () => {
      const r = results[Math.min(p.calls, results.length - 1)];
      p.calls++;
      return r instanceof Error ? Promise.reject(r) : Promise.resolve(r);
    },
  };
  return p;
}

describe("buildPrompt", () => {
  it("includes the category and only the last 10 avoid prompts", () => {
    const avoid = Array.from({ length: 15 }, (_, i) => `question number ${i}`);
    const text = buildPrompt("Food & Drink", avoid);
    expect(text).toContain("Category: Food & Drink");
    expect(text).not.toContain("question number 4\n");
    expect(text).toContain("question number 5");
    expect(text).toContain("question number 14");
  });
  it("says (none) with an empty avoid list", () => {
    expect(buildPrompt("Food & Drink", [])).toContain("(none)");
  });
  it("never asks the model for the answer", () => {
    expect(buildPrompt("Food & Drink", [])).toContain("Do NOT compute or include the answer");
  });
});

describe("generateValidatedQuestion", () => {
  it("returns a valid question on the first try", async () => {
    const out = await generateValidatedQuestion(fakeProvider([goodRaw]), CATS, []);
    expect(out).toMatchObject({ ok: true, attempts: 1 });
  });

  it("retries bad output up to 2 times, then discards", async () => {
    const bad = { ...goodRaw, hints: ["only one"] };
    const provider = fakeProvider([bad]);
    const out = await generateValidatedQuestion(provider, CATS, []);
    expect(provider.calls).toBe(3);
    expect(out).toMatchObject({ ok: false, error: null, attempts: 3 });
  });

  it("recovers if a retry produces a good question", async () => {
    const provider = fakeProvider([{ ...goodRaw, targetUnit: "pianos" }, goodRaw]);
    const out = await generateValidatedQuestion(provider, CATS, []);
    expect(out).toMatchObject({ ok: true, attempts: 2 });
  });

  it("does not retry rate limits, network or auth errors", async () => {
    for (const kind of ["rate_limit", "network", "auth"] as const) {
      const provider = fakeProvider([new LLMError(kind, "x")]);
      const out = await generateValidatedQuestion(provider, CATS, []);
      expect(provider.calls).toBe(1);
      expect(out.ok === false && out.error?.kind).toBe(kind);
    }
  });

  it("retries a bad_response error", async () => {
    const provider = fakeProvider([new LLMError("bad_response", "x"), goodRaw]);
    expect(await generateValidatedQuestion(provider, CATS, [])).toMatchObject({ ok: true, attempts: 2 });
  });

  it("rejects a question outside the chosen categories", async () => {
    const out = await generateValidatedQuestion(fakeProvider([goodRaw]), ["Food & Drink"], []);
    expect(out.ok).toBe(false);
  });

  it("rejects a question that repeats a recent prompt", async () => {
    const out = await generateValidatedQuestion(fakeProvider([goodRaw]), CATS, [pianoTuners.prompt.toUpperCase()]);
    expect(out.ok).toBe(false);
  });

  it("rejects an LLM-supplied question marked as bank", async () => {
    const out = await generateValidatedQuestion(fakeProvider([{ ...goodRaw, source: "bank" }]), CATS, []);
    expect(out.ok).toBe(false);
  });
});

describe("GroqProvider", () => {
  const groqBody = (obj: unknown) =>
    new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(obj) } }] }), { status: 200 });

  // key === null means "no key saved".
  const make = (fetchImpl: typeof fetch, key: string | null = "SECRET-KEY") =>
    new GroqProvider({ getKey: () => Promise.resolve(key ?? undefined), fetchImpl, rng: () => 0, now: () => 1 });

  it("sends the key in a header (not the URL) with JSON mode", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(groqBody(modelOutput));
    await make(fetchImpl as unknown as typeof fetch).generateQuestion(CATS, ["avoid me"]);

    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).not.toContain("SECRET-KEY");
    expect(url).toContain("api.groq.com");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe("Bearer SECRET-KEY");
    const body = JSON.parse(init.body as string);
    expect(body.response_format).toEqual({ type: "json_object" });
    expect(body.messages[0].content).toContain("assumptions");
    expect(body.messages[1].content).toContain("avoid me");
  });

  it("adds id, source, modelId and promptVersion itself", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(groqBody(modelOutput));
    const raw = (await make(fetchImpl as unknown as typeof fetch).generateQuestion(CATS, [])) as Record<string, unknown>;
    expect(raw["source"]).toBe("ai");
    expect(raw["promptVersion"]).toBe(PROMPT_VERSION);
    expect(typeof raw["modelId"]).toBe("string");
    expect(String(raw["id"])).toMatch(/^ai-/);
  });

  it.each([
    [429, "rate_limit"],
    [403, "auth"],
    [400, "auth"],
    [503, "network"],
    [418, "bad_response"],
  ])("maps HTTP %i to %s", async (status, kind) => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response("nope", { status }));
    await expect(make(fetchImpl as unknown as typeof fetch).generateQuestion(CATS, [])).rejects.toMatchObject({ kind });
  });

  it("maps a thrown fetch to a network error without leaking the key", async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new TypeError("Failed to fetch SECRET-KEY"));
    const err = await make(fetchImpl as unknown as typeof fetch).generateQuestion(CATS, []).catch((e: Error) => e);
    expect(err).toMatchObject({ kind: "network" });
    expect((err as Error).message).not.toContain("SECRET-KEY");
  });

  it("treats non-JSON text as a bad response", async () => {
    const body = new Response(JSON.stringify({ choices: [{ message: { content: "not json" } }] }), { status: 200 });
    const fetchImpl = vi.fn().mockResolvedValue(body);
    await expect(make(fetchImpl as unknown as typeof fetch).generateQuestion(CATS, [])).rejects.toMatchObject({ kind: "bad_response" });
  });

  it("is unavailable without a key and never calls the network", async () => {
    const fetchImpl = vi.fn();
    const p = make(fetchImpl as unknown as typeof fetch, null);
    expect(await p.isAvailable()).toBe(false);
    await expect(p.generateQuestion(CATS, [])).rejects.toMatchObject({ kind: "auth" });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe("ChromePromptApiProvider stub", () => {
  it("reports itself unavailable", async () => {
    expect(await new ChromePromptApiProvider().isAvailable()).toBe(false);
  });
});

describe("GroqProvider with the hosted proxy", () => {
  const ok = () =>
    new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(modelOutput) } }] }), { status: 200 });
  const make = (fetchImpl: typeof fetch, key: string | null, proxyUrl: string) =>
    new GroqProvider({ getKey: () => Promise.resolve(key ?? undefined), proxyUrl, fetchImpl, rng: () => 0, now: () => 1 });

  it("uses the proxy, sending only the prompt and shape with no key, when the player has no key", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(ok());
    const raw = (await make(fetchImpl as unknown as typeof fetch, null, "https://p.example.workers.dev/").generateQuestion(CATS, [])) as Record<string, unknown>;
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://p.example.workers.dev/generate");
    expect(Object.keys(init.headers as Record<string, string>)).not.toContain("Authorization");
    expect(Object.keys(JSON.parse(init.body as string)).sort()).toEqual(["prompt", "schema"]);
    expect(raw["source"]).toBe("ai");
  });

  it("prefers the player's own key and goes straight to Groq", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(ok());
    await make(fetchImpl as unknown as typeof fetch, "MY-KEY", "https://p.example.workers.dev").generateQuestion(CATS, []);
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("api.groq.com");
    expect((init.headers as Record<string, string>)["Authorization"]).toBe("Bearer MY-KEY");
  });

  it("is available with only a proxy, and unavailable with neither", async () => {
    const never = vi.fn() as unknown as typeof fetch;
    expect(await make(never, null, "https://p.example.workers.dev").isAvailable()).toBe(true);
    expect(await make(never, null, "").isAvailable()).toBe(false);
    await expect(make(never, null, "").generateQuestion(CATS, [])).rejects.toMatchObject({ kind: "auth" });
  });
});

describe("GroqProvider reports the proxy's upstream status", () => {
  it("adds Groq's status number to the message", async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "x", upstream: 503 }), { status: 502 }));
    const p = new GroqProvider({ getKey: () => Promise.resolve(undefined), proxyUrl: "https://p.example", fetchImpl: fetchImpl as unknown as typeof fetch });
    await expect(p.generateQuestion(CATS, [])).rejects.toMatchObject({ kind: "network", message: expect.stringContaining("Groq replied 503") });
  });
});

describe("GroqProvider records the model the proxy reports", () => {
  it("uses model from the answer as modelId", async () => {
    const body = { choices: [{ message: { content: JSON.stringify(modelOutput) } }], model: "openai/gpt-oss-20b" };
    const fetchImpl = vi.fn().mockResolvedValue(new Response(JSON.stringify(body), { status: 200 }));
    const p = new GroqProvider({ getKey: () => Promise.resolve(undefined), proxyUrl: "https://p.example", fetchImpl: fetchImpl as unknown as typeof fetch, rng: () => 0, now: () => 1 });
    const raw = (await p.generateQuestion(CATS, [])) as Record<string, unknown>;
    expect(raw["modelId"]).toBe("openai/gpt-oss-20b");
  });
});
