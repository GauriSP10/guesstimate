import { LIMITS } from "../../config";
import { h } from "../dom";
import type { Ctx } from "../ctx";
import { crumbs } from "./parts";

export function aiTag(): HTMLElement {
  return h("span", { class: "tag", "aria-label": "AI-generated question", title: "AI-generated question" }, "AI");
}

export function playScreen({ state, actions }: Ctx): HTMLElement {
  const session = state.session;
  const current = session?.current;
  if (!session || !current) return h("p", { class: "muted", role: "status" }, "Loading question...");

  const { question, hintsRevealed } = current;
  const questionNumber = session.entries.length + 1;
  const allHints = hintsRevealed >= LIMITS.hintCount;

  const hints = h(
    "ol",
    { class: "hints", "aria-label": "Hints so far" },
    ...question.hints.slice(0, hintsRevealed).map((hint, i) =>
      h("li", { class: "hint" }, h("strong", {}, `Hint ${i + 1}`), h("span", {}, hint)),
    ),
  );

  const numberField = (id: "low" | "high", label: string, value: string, autofocus: boolean): HTMLElement =>
    h(
      "label",
      { class: "field", for: id },
      h("span", { class: "field-label" }, label),
      h("input", {
        id,
        type: "text",
        inputmode: "decimal",
        autocomplete: "off",
        placeholder: id === "low" ? "e.g. 500" : "e.g. 5k",
        value,
        "data-autofocus": autofocus,
        "aria-describedby": "range-help range-error",
        oninput: (e) => {
          const v = (e.target as HTMLInputElement).value;
          if (id === "low") actions.setDraft(v, state.high);
          else actions.setDraft(state.low, v);
        },
      }),
    );

  const form = h(
    "form",
    {
      class: "stack tight",
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        actions.submit();
      },
    },
    h("div", { class: "row" }, numberField("low", "Low guess", state.low, true), numberField("high", "High guess", state.high, false)),
    h(
      "p",
      { class: "small muted", id: "range-help" },
      `In ${question.targetUnit}. High can be at most ${LIMITS.maxRangeRatio}x low.`,
    ),
    h("p", { class: "error", id: "range-error", role: "alert" }, state.formError),
    h(
      "div",
      { class: "row" },
      h("button", { class: "btn primary", type: "submit" }, "Submit"),
      h(
        "button",
        { class: "btn", type: "button", id: "hint-btn", disabled: allHints, onclick: () => actions.reveal() },
        allHints ? "No more hints" : `Hint ${hintsRevealed + 1} of ${LIMITS.hintCount}`,
      ),
    ),
  );

  return h(
    "div",
    { class: "stack" },
    crumbs(2),
    h(
      "div",
      { class: "meta" },
      h("span", { class: "counter" }, `Question ${questionNumber}`),
      h("span", { class: "pill" }, question.topic ?? question.category),
      question.source === "ai" ? aiTag() : null,
    ),
    h("h2", { class: "prompt" }, question.prompt),
    session.notice ? h("p", { class: "notice", role: "status" }, session.notice) : null,
    hintsRevealed > 0 ? hints : null,
    form,
    h("button", { class: "btn ghost exit", type: "button", onclick: () => actions.end() }, "End session"),
  );
}
