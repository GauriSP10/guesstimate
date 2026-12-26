import type { Category } from "../config";
import { isSession, type Session } from "../core/session";
import type { Question } from "../core/types";
import type { AiFailReason } from "../messages";

// Everything lives in chrome.storage.local. Nothing is ever written to
// chrome.storage.sync, so the API key stays on this device.
const KEY = {
  session: "session",
  apiKey: "groqApiKey",
  prefs: "prefs",
  buffer: "aiBuffer",
  recent: "recentPrompts",
  aiStatus: "aiStatus",
  seen: "seenQuestions",
  votes: "votes",
} as const;

async function read<T>(key: string): Promise<T | undefined> {
  const result = await chrome.storage.local.get(key);
  return result[key] as T | undefined;
}

async function write(key: string, value: unknown): Promise<void> {
  await chrome.storage.local.set({ [key]: value });
}

// ---- session -------------------------------------------------------------
export async function loadSession(): Promise<Session | null> {
  const value = await read<unknown>(KEY.session);
  return isSession(value) ? value : null;
}
export const saveSession = (s: Session): Promise<void> => write(KEY.session, s);
export const clearSession = (): Promise<void> => chrome.storage.local.remove(KEY.session);

// ---- preferences ---------------------------------------------------------
export interface Prefs {
  categories: Category[];
  useAi: boolean;
  /** "light" or "dark". Unset until the player picks one. */
  mode?: string;
  /** Custom topics the player added, and which of them are switched on. */
  topics?: string[];
  topicsOn?: string[];
  /** The color-wheel choice: hue in degrees, strength from 0.25 (soft) to 1 (vivid). */
  custom?: { hue: number; strength: number };
}
export const loadPrefs = (): Promise<Prefs | undefined> => read<Prefs>(KEY.prefs);
export const savePrefs = (p: Prefs): Promise<void> => write(KEY.prefs, p);

// ---- API key (read by the service worker; the UI only asks if one exists) -
export async function getApiKey(): Promise<string | undefined> {
  const key = await read<string>(KEY.apiKey);
  return typeof key === "string" && key.trim() !== "" ? key.trim() : undefined;
}
/** True if AI questions can be made: the player has a key, or a hosted proxy is set up. */
export async function hasAiAccess(proxyUrl: string): Promise<boolean> {
  return proxyUrl.trim() !== "" || (await getApiKey()) !== undefined;
}
export const setApiKey = (key: string): Promise<void> => write(KEY.apiKey, key.trim());
export const clearApiKey = (): Promise<void> => chrome.storage.local.remove([KEY.apiKey, "geminiApiKey"]);

// ---- AI prefetch buffer, avoid list, status ------------------------------
export async function getBuffer(setKey: string): Promise<unknown[]> {
  const all = (await read<Record<string, unknown[]>>(KEY.buffer)) ?? {};
  return all[setKey] ?? [];
}
export async function setBuffer(setKey: string, questions: Question[]): Promise<void> {
  const all = (await read<Record<string, unknown[]>>(KEY.buffer)) ?? {};
  all[setKey] = questions;
  await write(KEY.buffer, all);
}

export const getRecentPrompts = async (): Promise<string[]> => (await read<string[]>(KEY.recent)) ?? [];
export const setRecentPrompts = (prompts: string[]): Promise<void> => write(KEY.recent, prompts);

// ---- shared pool: questions already seen, and this player's recommends ----
const MAX_SEEN = 300;
const MAX_VOTES = 500;

export const getSeen = async (): Promise<Set<string>> => new Set((await read<string[]>(KEY.seen)) ?? []);
export async function addSeen(id: string): Promise<void> {
  const seen = (await read<string[]>(KEY.seen)) ?? [];
  if (!seen.includes(id)) await write(KEY.seen, [...seen, id].slice(-MAX_SEEN));
}

export type StoredVotes = Record<string, 1 | -1>;
export async function getVotes(): Promise<StoredVotes> {
  const raw = await read<Record<string, unknown>>(KEY.votes);
  const out: StoredVotes = {};
  for (const [id, v] of Object.entries(raw ?? {})) if (v === 1 || v === -1) out[id] = v;
  return out;
}
/** Remember this player's recommend for a question (0 removes it). Keeps the newest few hundred. */
export async function setVote(id: string, vote: 1 | -1 | 0): Promise<void> {
  const votes = await getVotes();
  delete votes[id];
  if (vote !== 0) votes[id] = vote;
  await write(KEY.votes, Object.fromEntries(Object.entries(votes).slice(-MAX_VOTES)));
}

export interface AiStatus {
  lastError?: { reason: AiFailReason; message: string; at: number };
  cooldownUntil?: number;
}
export const getAiStatus = async (): Promise<AiStatus> => (await read<AiStatus>(KEY.aiStatus)) ?? {};
export const setAiStatus = (s: AiStatus): Promise<void> => write(KEY.aiStatus, s);
