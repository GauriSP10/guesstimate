import { CATEGORIES, GROQ, type Category } from "../config";
import { LLMError, type LLMProvider } from "./provider";
import { GROQ_ENDPOINT, buildGroqRequest } from "./groq-request";
import { buildPrompt, PROMPT_VERSION } from "./prompt";

export interface GroqOptions {
  /** Where the key comes from (chrome.storage.local in the service worker). */
  getKey: () => Promise<string | undefined>;
  /** Hosted proxy address, used only when the player has no key of their own. Empty = none. */
  proxyUrl?: string;
  modelId?: string;
  fetchImpl?: typeof fetch;
  rng?: () => number;
  now?: () => number;
}

const str = { type: "string" } as const;

/** JSON Schema for the answer. No id, source or reference: code adds/computes those. */
export function buildResponseSchema(categories: readonly Category[]) {
  return {
    type: "object",
    properties: {
      category: { type: "string", enum: [...categories] },
      prompt: str,
      targetUnit: str,
      assumptions: {
        type: "array",
        items: {
          type: "object",
          properties: {
            name: str,
            value: { type: "number" },
            unit: str,
            op: { type: "string", enum: ["multiply", "divide"] },
            why: str,
          },
          required: ["name", "value", "unit", "op", "why"],
        },
      },
      hints: { type: "array", items: str, minItems: 3, maxItems: 3 },
      sanityCheck: str,
    },
    required: ["category", "prompt", "targetUnit", "assumptions", "hints", "sanityCheck"],
  };
}

/** The hosted proxy passes on Groq's status number as {upstream}; read it if present. */
async function upstreamStatus(response: Response): Promise<number | undefined> {
  try {
    const data = (await response.json()) as { upstream?: unknown };
    return typeof data.upstream === "number" ? data.upstream : undefined;
  } catch {
    return undefined;
  }
}

/** Groq adapter (OpenAI-compatible chat completions, JSON mode). */
export class GroqProvider implements LLMProvider {
  private readonly modelId: string;
  private readonly fetchImpl: typeof fetch;
  private readonly rng: () => number;
  private readonly now: () => number;

  constructor(private readonly options: GroqOptions) {
    this.modelId = options.modelId ?? GROQ.modelId;
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args));
    this.rng = options.rng ?? Math.random;
    this.now = options.now ?? Date.now;
  }

  private proxy(): string {
    return (this.options.proxyUrl ?? "").trim().replace(/\/+$/, "");
  }

  async isAvailable(): Promise<boolean> {
    const key = await this.options.getKey();
    return (typeof key === "string" && key.trim() !== "") || this.proxy() !== "";
  }

  async generateQuestion(categories: readonly Category[], avoidList: readonly string[], topics: readonly string[] = []): Promise<unknown> {
    // A key the player pasted wins. Otherwise use the hosted proxy, if there is one.
    const key = (await this.options.getKey())?.trim();
    const proxy = this.proxy();
    if (!key && !proxy) throw new LLMError("auth", "No Groq API key saved.");
    // One subject per question: a category or a custom topic, chosen evenly.
    const subjects: (Category | { topic: string })[] = [...categories, ...topics.map((topic) => ({ topic }))];
    const subject = subjects[Math.floor(this.rng() * subjects.length)];
    if (!subject) throw new LLMError("bad_response", "No category or topic to generate for.");
    const topic = typeof subject === "string" ? undefined : subject.topic;

    const prompt = buildPrompt(subject, avoidList);
    // For a topic the AI picks the nearest of the six categories; otherwise the category is fixed.
    const schema = buildResponseSchema(typeof subject === "string" ? [subject] : CATEGORIES);
    // Direct to Groq with the player's key; through the proxy, send just the prompt and shape.
    const body = key ? buildGroqRequest(prompt, schema, this.modelId) : { prompt, schema };

    let response: Response;
    try {
      response = await this.fetchImpl(key ? GROQ_ENDPOINT : `${proxy}/generate`, {
        method: "POST",
        // Key goes in a header, not the URL, so it never lands in logs or history.
        // Through the proxy there is no key here at all: the proxy adds its own.
        headers: key ? { "Content-Type": "application/json", Authorization: `Bearer ${key}` } : { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
    } catch {
      throw new LLMError("network", "Could not reach Groq.");
    }

    if (response.status === 429) throw new LLMError("rate_limit", "Groq rate limit reached (HTTP 429).");
    if (response.status === 400 || response.status === 401 || response.status === 403) {
      throw new LLMError("auth", `Groq rejected the request or key (HTTP ${response.status}).`);
    }
    if (response.status >= 500) {
      const upstream = await upstreamStatus(response);
      throw new LLMError("network", `Groq is unavailable (HTTP ${response.status}${upstream ? `, Groq replied ${upstream}` : ""}).`);
    }
    if (!response.ok) throw new LLMError("bad_response", `Unexpected Groq response (HTTP ${response.status}).`);

    let text: unknown;
    let reportedModel: string | undefined; // the model Groq says answered
    try {
      const data = (await response.json()) as {
        choices?: { message?: { content?: unknown } }[];
        model?: unknown;
      };
      if (typeof data.model === "string") reportedModel = data.model;
      text = data.choices?.[0]?.message?.content;
    } catch {
      throw new LLMError("bad_response", "Groq returned something that was not JSON.");
    }
    if (typeof text !== "string") throw new LLMError("bad_response", "Groq returned no text.");

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new LLMError("bad_response", "Groq's answer was not valid JSON.");
    }
    if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) {
      throw new LLMError("bad_response", "Groq's answer was not a JSON object.");
    }

    return {
      ...parsed,
      // Added here, never taken from the AI's answer.
      ...(topic !== undefined ? { topic } : { topic: undefined }),
      id: `ai-${this.now().toString(36)}-${Math.floor(this.rng() * 1e6).toString(36)}`,
      source: "ai",
      modelId: reportedModel ?? this.modelId,
      promptVersion: PROMPT_VERSION,
    };
  }
}
