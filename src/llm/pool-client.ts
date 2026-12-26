import type { Category } from "../config";
import type { Vote } from "../core/pool";
import type { Question } from "../core/types";
import { validateQuestion } from "../core/validate";

export interface PoolOptions {
  /** The hosted proxy's address. Empty means there is no shared pool. */
  url: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Talks to the shared question pool on the hosted proxy. Every method fails
 * quietly: the pool is a bonus, and the game works the same without it.
 */
export class PoolClient {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly options: PoolOptions) {
    this.fetchImpl = options.fetchImpl ?? ((...args) => fetch(...args));
    this.timeoutMs = options.timeoutMs ?? 5_000;
  }

  get enabled(): boolean {
    return this.base() !== "";
  }

  private base(): string {
    return this.options.url.trim().replace(/\/+$/, "");
  }

  private async post(path: string, body: unknown): Promise<unknown> {
    if (!this.enabled) return undefined;
    try {
      const response = await this.fetchImpl(`${this.base()}${path}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!response.ok) return undefined;
      return (await response.json()) as unknown;
    } catch {
      return undefined;
    }
  }

  /**
   * A few well-liked questions from other players, best-first by the server's
   * pick. Anything that does not pass our own checks is dropped: the pool is
   * trusted no more than the AI is.
   */
  async candidates(categories: readonly Category[]): Promise<Question[]> {
    const data = await this.post("/pool/next", { categories });
    const list = typeof data === "object" && data !== null ? (data as { questions?: unknown }).questions : undefined;
    if (!Array.isArray(list)) return [];
    return list.flatMap((raw: unknown) => {
      const result = validateQuestion(raw);
      if (!result.ok) return [];
      const q = result.value.question;
      return q.source === "ai" && q.topic === undefined && categories.includes(q.category) ? [q] : [];
    });
  }

  /** Offer a question we generated to the shared pool. The server checks it again. */
  async submit(question: Question): Promise<void> {
    if (question.topic !== undefined) return; // custom-topic questions stay on the player's device
    await this.post("/pool/add", { question });
  }

  /** Tell the server a player moved their recommend from `previous` to `vote`. */
  async vote(id: string, vote: Vote, previous: Vote): Promise<void> {
    await this.post("/pool/vote", { id, vote, previous });
  }
}
