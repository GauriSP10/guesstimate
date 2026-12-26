import { buildExplanation } from "../../core/explain";
import { evaluateChain } from "../../core/evaluate";
import { formatNumber, formatUnit } from "../../core/format";
import type { Question } from "../../core/types";
import type { Ctx } from "../ctx";
import { h } from "../dom";

/** Guided progress arrows: Question -> Estimate -> Result. */
export function crumbs(active: 1 | 2 | 3): HTMLElement {
  const labels = ["Question", "Estimate", "Result"];
  const items: HTMLElement[] = [];
  labels.forEach((label, i) => {
    const n = i + 1;
    if (i > 0) items.push(h("li", { class: "sep", "aria-hidden": "true" }));
    items.push(
      h(
        "li",
        { class: `step${n < active ? " done" : ""}`, "aria-current": n === active ? "step" : undefined },
        h("span", { class: "num" }, String(n)),
        h("span", { class: "lbl" }, label),
      ),
    );
  });
  return h("ol", { class: "crumbs", "aria-label": "Progress" }, ...items);
}

interface NodeSpec {
  index: number;
  op: string;
  value: string;
  unit: string;
  name: string;
  details: string[];
  final?: boolean;
}

function node({ state, actions }: Ctx, spec: NodeSpec): HTMLElement {
  const open = state.openNodes.includes(spec.index);
  return h(
    "li",
    { class: `node${open ? " open" : ""}${spec.final ? " final" : ""}` },
    h(
      "button",
      {
        class: "node-btn",
        type: "button",
        "data-node": String(spec.index),
        "aria-expanded": String(open),
        onclick: () => actions.toggleNode(spec.index),
      },
      h("span", { class: "node-op" }, spec.op),
      h("span", { class: "node-val" }, spec.value, " ", h("small", {}, spec.unit)),
      h("span", { class: "node-name" }, spec.name),
      h("span", { class: "node-more", "aria-hidden": "true" }),
    ),
    open ? h("div", { class: "node-detail" }, ...spec.details.map((d) => h("p", {}, d))) : null,
  );
}

/**
 * The guided chain: this -> this -> estimate. Tap a step to reveal why;
 * The last step holds the sanity check and the good range.
 */
export function chainView(ctx: Ctx, question: Question): HTMLElement {
  const { steps } = evaluateChain(question.assumptions);
  const e = buildExplanation(question);

  const items: HTMLElement[] = [];
  steps.forEach((step, i) => {
    const a = step.assumption;
    items.push(
      node(ctx, {
        index: i,
        op: i === 0 ? "start" : a.op === "multiply" ? "×" : "÷",
        value: formatNumber(a.value, 6),
        unit: formatUnit(a.unit),
        name: a.name,
        details: [a.why, `So far: ${formatNumber(step.after)}`],
      }),
    );
    items.push(h("li", { class: "arrow", "aria-hidden": "true" }));
  });
  items.push(
    node(ctx, {
      index: steps.length,
      op: "=",
      value: `≈ ${e.final.estimateText}`,
      unit: question.targetUnit,
      name: "Estimate",
      details: [`Sanity check: ${question.sanityCheck}`, `A good player's range: ${e.final.goodLowText} to ${e.final.goodHighText} ${question.targetUnit}.`],
      final: true,
    }),
  );

  return h(
    "section",
    { class: "chain-wrap", "aria-label": "How it adds up" },
    h("h3", { class: "chain-title" }, "How it adds up"),
    h("ol", { class: "chain" }, ...items),
  );
}
