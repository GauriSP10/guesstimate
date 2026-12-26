import type { Category } from "./config";
import type { Vote } from "./core/pool";
import type { Question } from "./core/types";

/** Popup -> service worker. The API key never travels in a message. */
export type Request =
  | { type: "getQuestion"; categories: Category[]; topics?: string[] }
  | { type: "prefill"; categories: Category[]; topics?: string[] }
  | { type: "status"; categories: Category[]; topics?: string[] }
  | { type: "vote"; id: string; vote: Vote; previous: Vote };

export type AiFailReason = "no_key" | "empty" | "rate_limit" | "network" | "auth" | "error";

export type QuestionResponse =
  | { ok: true; question: Question }
  | { ok: false; reason: AiFailReason; message: string };

export interface StatusResponse {
  hasKey: boolean;
  buffered: number;
  target: number;
  filling: boolean;
  lastError?: { reason: AiFailReason; message: string; at: number };
}

/** Short, friendly text for the small notice shown when a built-in question is used. */
export function fallbackNotice(reason: AiFailReason): string {
  switch (reason) {
    case "rate_limit":
      return "AI is rate-limited right now, so this is a built-in question.";
    case "network":
      return "Couldn't reach Groq, so this is a built-in question.";
    case "auth":
      return "Groq rejected your key (check Settings). Using a built-in question.";
    case "no_key":
      return "";
    case "empty":
      return "No AI question was ready yet, so this is a built-in question.";
    case "error":
      return "AI had a problem, so this is a built-in question.";
  }
}
