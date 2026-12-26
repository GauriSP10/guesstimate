// Custom topics: a short subject a player types (like "Space" or "Cricket") that
// the AI writes questions about. They stay on the player's device. This is the
// only player-typed text that reaches the AI, so it is cleaned hard first.

export const MAX_TOPICS = 5;
export const TOPIC_MIN_LENGTH = 2;
export const TOPIC_MAX_LENGTH = 30;

/** Letters and numbers (any language) with a few joiners. No symbols, quotes or line breaks. */
const ALLOWED = /^[\p{L}\p{N}][\p{L}\p{N} '&.-]*$/u;

/**
 * A light filter for clearly unsuitable subjects, matched as whole words (so
 * "Essex" is fine). It is a first line only: the AI is also told to keep every
 * question suitable for all ages, and every question still has to pass the
 * game's checks.
 */
const BLOCKED = new Set([
  "sex", "sexual", "sexy", "porn", "porno", "pornography", "nsfw", "nude", "nudes", "naked", "erotic", "fetish",
  "rape", "suicide", "nazi", "nazis", "hitler", "gore", "genocide",
]);

export const TOPIC_RULES = `Use ${TOPIC_MIN_LENGTH} to ${TOPIC_MAX_LENGTH} letters or numbers, and keep it suitable for all ages.`;

/** The cleaned topic, or null if it is not acceptable. */
export function cleanTopic(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const topic = input.replace(/\s+/g, " ").trim();
  if (topic.length < TOPIC_MIN_LENGTH || topic.length > TOPIC_MAX_LENGTH) return null;
  if (!ALLOWED.test(topic)) return null;
  const words = topic.toLowerCase().split(/[^\p{L}\p{N}]+/u);
  if (words.some((w) => BLOCKED.has(w))) return null;
  return topic;
}

/** Same topic, ignoring case and spacing. */
export const sameTopic = (a: string, b: string): boolean => a.toLowerCase() === b.toLowerCase();

/** Keep the acceptable topics from untrusted input: cleaned, no repeats, at most MAX_TOPICS. */
export function cleanTopics(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const out: string[] = [];
  for (const raw of input as unknown[]) {
    const topic = cleanTopic(raw);
    if (topic !== null && !out.some((t) => sameTopic(t, topic))) out.push(topic);
    if (out.length >= MAX_TOPICS) break;
  }
  return out;
}
