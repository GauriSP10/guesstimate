import { formatNumber } from "../../core/format";
import { rangeViz } from "../../core/viz";
import { h } from "../dom";
import { checkIcon, crossIcon } from "../icons";
import type { Question } from "../../core/types";
import type { Ctx } from "../ctx";
import { aiTag } from "./play";
import { chainView, crumbs } from "./parts";
import { animatedBadge } from "./play-animation";
import { voteRow } from "./vote";

function vizBar(low: number, high: number, answer: number): HTMLElement {
  const v = rangeViz(low, high, answer);
  const range = h("div", { class: "viz-range" });
  range.style.left = `${v.lowPct}%`;
  range.style.width = `${Math.max(v.highPct - v.lowPct, 1)}%`;
  const marker = h("div", { class: "viz-answer" });
  marker.style.left = `${v.answerPct}%`;
  return h(
    "div",
    { class: "viz", "aria-hidden": "true" },
    h("div", { class: "viz-track" }, range, marker),
    h(
      "div",
      { class: "viz-legend" },
      h("span", {}, h("i", { class: "swatch range" }), "Your range"),
      h("span", {}, h("i", { class: "swatch answer" }), "Answer"),
    ),
  );
}

/** The pieces shared by the live result and the review of a finished question. */
export function resultParts(
  ctx: Ctx,
  question: Question,
  answer: { range: { low: number; high: number }; reference: number; pass: boolean },
  hintsRevealed: number,
): HTMLElement[] {
  const unit = question.targetUnit;
  const pass = answer.pass;

  // Pass/fail is shown by the word, an icon and the border style, never color alone.
  const verdict = h(
    "div",
    { class: `verdict ${pass ? "pass" : "fail"}` },
    animatedBadge(
      ctx,
      pass ? "pass" : "fail",
      "verdict-anim",
      h("span", { class: "verdict-icon" }, pass ? checkIcon(20) : crossIcon(18)),
    ),
    h(
      "div",
      {},
      h("h2", { class: "verdict-word", tabindex: -1, "data-autofocus": true }, pass ? "PASS" : "FAIL"),
      h("p", { class: "verdict-sub" }, pass ? "The answer is inside your range." : "The answer is outside your range."),
    ),
  );

  const answerLine = h(
    "div",
    { class: "answer-line" },
    h("span", { class: "answer-label" }, "Reference answer"),
    h("div", { class: "answer-main" }, h("span", { class: "answer-num" }, formatNumber(answer.reference)), h("span", { class: "answer-unit" }, unit)),
    h(
      "p",
      { class: "answer-range" },
      `You said ${formatNumber(answer.range.low, 6)} to ${formatNumber(answer.range.high, 6)} · ${hintsRevealed} of 3 hints used`,
      question.source === "ai" ? " " : null,
      question.source === "ai" ? aiTag() : null,
    ),
  );

  const vote = voteRow(ctx, question);
  return [verdict, answerLine, chainView(ctx, question), vizBar(answer.range.low, answer.range.high, answer.reference), ...(vote ? [vote] : [])];
}

export function resultScreen(ctx: Ctx): HTMLElement {
  const { state, actions } = ctx;
  const current = state.session?.current;
  const answer = current?.answer;
  if (!current || !answer) return h("p", { class: "muted", role: "status" }, "Loading result...");

  return h(
    "div",
    { class: "result fill" },
    h("div", { class: "result-body" }, crumbs(3), ...resultParts(ctx, current.question, answer, current.hintsRevealed)),
    h(
      "div",
      { class: "actions row" },
      h("button", { class: "btn primary", type: "button", onclick: () => void actions.next() }, "Next question"),
      h("button", { class: "btn", type: "button", onclick: () => actions.end() }, "End session"),
    ),
  );
}
