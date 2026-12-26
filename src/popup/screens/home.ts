import { CATEGORIES, type Category } from "../../config";
import { MAX_TOPICS, TOPIC_MAX_LENGTH } from "../../core/topics";
import { h } from "../dom";
import type { Ctx } from "../ctx";
import { playOnce } from "../lottie";

// Decorative only (hidden from screen readers); the label carries the meaning.
const ICONS: Record<Category, string> = {
  "Everyday Life": "🏠",
  "Science & Nature": "🌿",
  "Money & Business": "💰",
  "Places & Cities": "🏙️",
  "Tech & Internet": "💻",
  "Food & Drink": "🍜",
};

// One badge element for the whole popup session. The screen is redrawn several
// times while the popup loads, so we reuse the same element (with the animation
// already inside it) instead of making a new, empty one each time.
let heroBox: HTMLElement | null = null;

function heroBadge(): HTMLElement {
  if (heroBox) return heroBox;
  const box = h("span", { class: "lottie hero-anim", "aria-hidden": "true" });
  heroBox = box;
  queueMicrotask(() => {
    const stage = h("span", { class: "lottie-stage" });
    box.append(stage);
    if (!playOnce(stage, "hero")) stage.remove();
  });
  return box;
}

/** The player's own topics: chips to switch on and off, and a box to add more. Needs AI, so it is hidden without it. */
function topicsSection({ state, actions }: Ctx): HTMLElement | null {
  if (!(state.hasKey || state.hostedAi)) return null;

  const chips = state.topics.map((topic) =>
    h(
      "div",
      { class: "topic-row" },
      h(
        "label",
        { class: "chip" },
        h("input", {
          type: "checkbox",
          "data-topic": topic,
          checked: state.topicsOn.includes(topic),
          onchange: () => actions.toggleTopic(topic),
        }),
        h(
          "span",
          { class: "chip-body" },
          h("span", { class: "chip-icon", "aria-hidden": "true" }, "✨"),
          h("span", { class: "chip-text" }, topic),
        ),
      ),
      h(
        "button",
        { class: "icon-btn topic-x", type: "button", "aria-label": `Remove topic ${topic}`, title: "Remove", onclick: () => actions.removeTopic(topic) },
        "×",
      ),
    ),
  );

  const input = h("input", {
    id: "topic-input",
    type: "text",
    maxlength: TOPIC_MAX_LENGTH,
    autocomplete: "off",
    spellcheck: false,
    placeholder: "e.g. Space, Cricket, Coffee",
    value: state.topicDraft,
    "aria-describedby": "topic-help",
    oninput: (e) => actions.setTopicDraft((e.target as HTMLInputElement).value),
  });

  return h(
    "fieldset",
    { class: "topics own-topics" },
    h("legend", {}, "Your own topics"),
    chips.length > 0 ? h("div", { class: "chips" }, ...chips) : null,
    state.topics.length < MAX_TOPICS
      ? h(
          "form",
          {
            class: "topic-form",
            onsubmit: (e) => {
              e.preventDefault();
              actions.addTopic();
            },
          },
          h("label", { class: "field", for: "topic-input" }, h("span", { class: "field-label" }, "Add a topic"), input),
          h("button", { class: "btn small-btn", type: "submit" }, "Add"),
        )
      : h("p", { class: "small muted" }, `That's the limit of ${MAX_TOPICS} topics. Remove one to add another.`),
    state.topicError ? h("p", { class: "notice", role: "status" }, state.topicError) : null,
    h("p", { class: "small muted", id: "topic-help" }, "Only you see your topics. AI writes the questions, and code works out the answers."),
  );
}

export function homeScreen(ctx: Ctx): HTMLElement {
  const { state, actions } = ctx;
  const aiOn = (state.hasKey || state.hostedAi) && state.useAi;
  // Custom topics only work with AI-written questions.
  const none = state.selected.length + (aiOn ? state.topicsOn.length : 0) === 0;
  const topicsNeedAi = none && !aiOn && state.topicsOn.length > 0;

  const chips = CATEGORIES.map((category) =>
    h(
      "label",
      { class: "chip" },
      h("input", {
        type: "checkbox",
        "data-cat": category,
        checked: state.selected.includes(category),
        onchange: () => actions.toggleCategory(category),
      }),
      h(
        "span",
        { class: "chip-body" },
        h("span", { class: "chip-icon", "aria-hidden": "true" }, ICONS[category]),
        h("span", { class: "chip-text" }, category),
      ),
    ),
  );

  const aiCard = h(
    "div",
    { class: "card ai-card" },
    h(
      "label",
      { class: "toggle" },
      h("input", {
        type: "checkbox",
        id: "use-ai",
        disabled: !(state.hasKey || state.hostedAi),
        checked: (state.hasKey || state.hostedAi) && state.useAi,
        "aria-describedby": "ai-help",
        onchange: (e) => actions.setUseAi((e.target as HTMLInputElement).checked),
      }),
      h("span", { class: "toggle-label" }, "AI-written questions"),
    ),
    h(
      "p",
      { class: "small muted", id: "ai-help" },
      state.hasKey || state.hostedAi
        ? "Fresh questions written by AI. If one isn't ready, you'll get a built-in question instead."
        : "Needs a free Groq key. Add one in Settings to unlock this. Built-in questions work without it.",
    ),
  );

  return h(
    "div",
    { class: "stack" },
    h(
      "div",
      { class: "hero" },
      h(
        "div",
        { class: "hero-row" },
        h("h1", { class: "headline", tabindex: -1, "data-autofocus": true }, "How close can you guess?"),
        heroBadge(),
      ),
      h("p", { class: "muted" }, "Give a range. If the answer lands inside it, you pass."),
      h("ol", { class: "how", "aria-label": "How it works" }, h("li", {}, "Pick topics"), h("li", {}, "Guess a range"), h("li", {}, "See how it adds up")),
    ),
    h(
      "section",
      { class: "card intro", "aria-label": "About Fermi-style reasoning" },
      h("h2", { class: "intro-title" }, "Fermi-style reasoning"),
      h(
        "p",
        { class: "small" },
        "Hard questions get easy when you split them into pieces you can guess. Estimate each piece, combine them, and you land closer than you'd expect. No searching needed.",
      ),
      h("p", { class: "small muted" }, "Example: how many piano tuners work in a city?"),
      h(
        "ol",
        { class: "mini-chain", "aria-label": "People, then pianos, then tunings per year, then tuners" },
        ...["People", "Pianos", "Tunings", "Tuners"].flatMap((label, i) => [
          i > 0 ? h("li", { class: "mini-arrow", "aria-hidden": "true" }) : null,
          h("li", { class: "mini-step" }, label),
        ]),
      ),
      h("p", { class: "small muted" }, "Guesstimate gives you a question, you guess a range, and it shows how the answer adds up."),
    ),
    h("fieldset", { class: "topics" }, h("legend", {}, "Pick categories"), h("div", { class: "chips" }, ...chips)),
    aiCard,
    topicsSection(ctx),
    none
      ? h(
          "p",
          { class: "small muted", role: "status" },
          topicsNeedAi ? "Your topics need AI-written questions. Turn that on, or pick a category." : "Pick at least one category or topic to play.",
        )
      : null,
    h("button", { class: "btn primary big", type: "button", disabled: none, onclick: () => void actions.start() }, "Start playing"),
  );
}
