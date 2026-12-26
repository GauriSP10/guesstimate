import { h } from "../dom";
import type { Ctx } from "../ctx";

export function settingsScreen(ctx: Ctx): HTMLElement {
  const { state, actions } = ctx;
  const input = h("input", {
    id: "api-key",
    type: "password",
    autocomplete: "off",
    spellcheck: false,
    placeholder: state.hasKey ? "Saved. Paste a new key to replace it" : "Paste your Groq API key",
    "data-autofocus": true,
    "aria-describedby": "key-help",
  }) as HTMLInputElement;

  const status = state.status;
  const statusLines: HTMLElement[] = [];
  if (state.hostedAi && !state.hasKey) {
    statusLines.push(h("p", { class: "small muted" }, "AI questions already work without a key. Add your own only if you prefer."));
  }
  if (state.hasKey || state.hostedAi) {
    if (state.hasKey) statusLines.push(h("p", { class: "small" }, "A key is saved on this device."));
    if (status) {
      statusLines.push(
        h("p", { class: "small muted" }, `AI questions ready: ${status.buffered} of ${status.target}${status.filling ? " (filling...)" : ""}`),
      );
      if (status.lastError) statusLines.push(h("p", { class: "notice", role: "status" }, `Last AI problem: ${status.lastError.message}`));
    }
  }

  return h(
    "div",
    { class: "stack" },
    h("h2", { class: "headline", tabindex: -1 }, "Settings"),
    h(
      "div",
      { class: "card stack tight" },
      h("h3", { class: "card-title" }, "Groq API key (optional)"),
      h(
        "p",
        { class: "small", id: "key-help" },
        "Paste a free key from ",
        h("a", { href: "https://console.groq.com/keys", target: "_blank", rel: "noopener noreferrer" }, "the Groq console"),
        " to get AI-written questions. It's stored only in this browser, never synced, and only used to call Groq's API.",
      ),
      h("label", { class: "field", for: "api-key" }, h("span", { class: "field-label" }, "API key"), input),
      state.settingsMessage ? h("p", { class: "small", role: "status" }, state.settingsMessage) : null,
      h(
        "div",
        { class: "row" },
        h("button", { class: "btn primary", type: "button", onclick: () => void actions.saveKey(input.value) }, "Save key"),
        state.hasKey ? h("button", { class: "btn", type: "button", onclick: () => void actions.clearKey() }, "Clear key") : null,
      ),
      ...statusLines,
    ),
    h("button", { class: "btn ghost back", type: "button", onclick: () => actions.closeSettings() }, "Back"),
  );
}
