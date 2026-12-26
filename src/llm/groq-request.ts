// Shared by the extension (player's own key) and the hosted proxy, so both send
// Groq exactly the same request. Pure: no imports, no browser APIs.

export const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
export const MAX_OUTPUT_TOKENS = 2_000;
const TEMPERATURE = 0.8;

/** Groq in JSON mode, with the answer's shape spelled out in the system message. */
export function buildGroqRequest(prompt: string, schema: unknown, model: string): Record<string, unknown> {
  return {
    model,
    messages: [
      {
        role: "system",
        content: "You reply with ONLY one JSON object, no other text. It must follow this JSON Schema exactly:\n" + JSON.stringify(schema),
      },
      { role: "user", content: prompt },
    ],
    response_format: { type: "json_object" },
    temperature: TEMPERATURE,
    max_tokens: MAX_OUTPUT_TOKENS,
  };
}
