import { summarize } from "../../core/session";
import { formatNumber } from "../../core/format";
import { h } from "../dom";
import { checkIcon, crossIcon } from "../icons";
import { animatedBadge } from "./play-animation";
import type { Ctx } from "../ctx";
import { aiTag } from "./play";

export function summaryScreen(ctx: Ctx): HTMLElement {
  const { state, actions } = ctx;
  const session = state.session;
  if (!session) return h("p", {}, "No session.");
  const summary = summarize(session);

  const list =
    session.entries.length === 0
      ? h("p", { class: "muted" }, "No questions answered this session.")
      : h(
          "ol",
          { class: "log" },
          ...session.entries.map((entry, index) => {
            const content = [
              h(
                "span",
                { class: `badge ${entry.pass ? "pass" : "fail"}` },
                entry.pass ? checkIcon(12) : crossIcon(11),
                entry.pass ? "PASS" : "FAIL",
              ),
              h(
                "div",
                { class: "log-text" },
                h("div", { class: "log-prompt" }, entry.prompt, entry.source === "ai" ? " " : null, entry.source === "ai" ? aiTag() : null),
                h(
                  "div",
                  { class: "small muted" },
                  `You: ${formatNumber(entry.range.low, 6)} to ${formatNumber(entry.range.high, 6)}. Answer: ${formatNumber(entry.reference)} ${entry.targetUnit}. Hints used: ${entry.hintsUsed}.`,
                ),
              ),
            ];
            const cls = `card log-item ${entry.pass ? "pass" : "fail"}`;
            // Tap a question to see its details again (older saved sessions don't have them).
            return h(
              "li",
              {},
              entry.question
                ? h(
                    "button",
                    { class: `${cls} log-open`, type: "button", "data-review-row": index, "aria-label": `Question ${index + 1}: ${entry.pass ? "passed" : "failed"}. Show details`, onclick: () => actions.openReview(index) },
                    ...content,
                    h("span", { class: "log-go", "aria-hidden": "true" }),
                  )
                : h("div", { class: cls }, ...content),
            );
          }),
        );

  return h(
    "div",
    { class: "stack" },
    h(
      "div",
      { class: "summary-head" },
      h("h2", { class: "headline", tabindex: -1, "data-autofocus": true }, "Session complete"),
      // A little sparkle when at least half the questions passed.
      summary.total > 0 && summary.passed * 2 >= summary.total ? animatedBadge(ctx, "sparkle", "sparkle-anim", null) : null,
    ),
    h("p", { class: "totals", role: "status" }, summary.text),
    session.entries.some((e) => e.question) ? h("p", { class: "small muted" }, "Tap a question to see how it adds up.") : null,
    list,
    h("button", { class: "btn primary big", type: "button", onclick: () => void actions.newGame() }, "New game"),
  );
}
