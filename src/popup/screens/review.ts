import { h } from "../dom";
import type { Ctx } from "../ctx";
import { aiTag } from "./play";
import { resultParts } from "./result";

/** One finished question, opened from the summary: the same details the player saw after answering. */
export function reviewScreen(ctx: Ctx): HTMLElement {
  const { state, actions } = ctx;
  const session = state.session;
  const index = state.reviewIndex;
  const entry = session && index !== null ? session.entries[index] : undefined;
  if (!session || index === null || !entry?.question) {
    return h("button", { class: "btn ghost back", type: "button", onclick: () => actions.closeReview() }, "Back");
  }

  const total = session.entries.length;
  const hasQuestion = (i: number): boolean => Boolean(session.entries[i]?.question);
  const prev = index - 1;
  const next = index + 1;

  return h(
    "div",
    { class: "result fill" },
    h(
      "div",
      { class: "result-body" },
      h(
        "div",
        { class: "review-head" },
        h("span", { class: "small muted" }, `Question ${index + 1} of ${total}`),
        h(
          "h2",
          { class: "review-prompt", tabindex: -1, "data-autofocus": true },
          entry.question.prompt,
          entry.source === "ai" ? " " : null,
          entry.source === "ai" ? aiTag() : null,
        ),
      ),
      ...resultParts(ctx, entry.question, { range: entry.range, reference: entry.reference, pass: entry.pass }, entry.hintsUsed),
    ),
    h(
      "div",
      { class: "actions row" },
      h("button", { class: "btn primary", type: "button", onclick: () => actions.closeReview() }, "Back to summary"),
      prev >= 0 && hasQuestion(prev) ? h("button", { class: "btn", type: "button", onclick: () => actions.openReview(prev) }, "Previous") : null,
      next < total && hasQuestion(next) ? h("button", { class: "btn", type: "button", onclick: () => actions.openReview(next) }, "Next") : null,
    ),
  );
}
