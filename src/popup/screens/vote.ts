import type { Question } from "../../core/types";
import { h } from "../dom";
import type { Ctx } from "../ctx";

/**
 * A small "Would you recommend this?" toggle. Questions people recommend are
 * shown to more players. Only for AI questions, and only when the shared pool
 * exists (otherwise there is nobody to pass the recommend on to).
 */
export function voteRow(ctx: Ctx, question: Question): HTMLElement | null {
  const { state, actions } = ctx;
  // Custom-topic questions are personal and never shared, so there is nothing to recommend.
  if (question.source !== "ai" || question.topic !== undefined || !state.hostedAi) return null;
  const current = state.votes[question.id];

  const option = (value: 1 | -1, emoji: string, label: string): HTMLElement =>
    h(
      "button",
      {
        class: `vote-btn${current === value ? " on" : ""}`,
        type: "button",
        "data-vote": value,
        "aria-pressed": String(current === value),
        onclick: () => actions.vote(question.id, value),
      },
      `${emoji} ${label}`,
    );

  return h(
    "div",
    { class: "vote", role: "group", "aria-label": "Would you recommend this question?" },
    h("span", { class: "vote-label" }, "Recommend this question?"),
    h("div", { class: "vote-options" }, option(1, "👍", "Yes"), option(-1, "👎", "No")),
    current ? h("p", { class: "small muted vote-thanks", role: "status" }, "Thanks! Questions people like are shown to more players.") : null,
  );
}
