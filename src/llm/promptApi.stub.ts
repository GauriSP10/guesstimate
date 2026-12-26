import type { LLMProvider } from "./provider";

/**
 * ===== STUB: NOT IMPLEMENTED (future work) =====
 * Placeholder for a Chrome on-device (Prompt API / on-device model) adapter.
 * It satisfies LLMProvider so it can be dropped in later without touching the
 * game, but it reports itself as unavailable and is not used anywhere in v1.
 */
export class ChromePromptApiProvider implements LLMProvider {
  isAvailable(): Promise<boolean> {
    return Promise.resolve(false);
  }

  // Parameters omitted on purpose: the stub ignores them (see LLMProvider).
  generateQuestion(): Promise<unknown> {
    return Promise.reject(new Error("The Chrome on-device (Prompt API) provider is not implemented yet."));
  }
}
