import { CATEGORIES, DISCLAIMER, PROXY, type Category } from "../config";
import { checkRange, parseNumberInput } from "../core/scoring";
import { MAX_TOPICS, TOPIC_RULES, cleanTopic, cleanTopics, sameTopic } from "../core/topics";
import { pickBankQuestion } from "../core/pick";
import {
  beginQuestion,
  endSession,
  phaseOf,
  revealHint,
  setDraft,
  startSession,
  submitAnswer,
  type Session,
} from "../core/session";
import type { Question } from "../core/types";
import { loadBank } from "../data/bank";
import { fallbackNotice, type QuestionResponse, type Request, type StatusResponse } from "../messages";
import {
  clearApiKey,
  clearSession,
  getApiKey,
  getVotes,
  loadPrefs,
  loadSession,
  saveSession,
  savePrefs,
  setApiKey,
  setVote,
} from "../storage/store";
import type { Actions, Ctx, UiState } from "./ctx";
import { h } from "./dom";
import { homeScreen } from "./screens/home";
import { playScreen } from "./screens/play";
import { resultScreen } from "./screens/result";
import { settingsScreen } from "./screens/settings";
import { summaryScreen } from "./screens/summary";
import { reviewScreen } from "./screens/review";
import { moonIcon, sunIcon } from "./icons";
import { isColorMode, systemMode } from "./mode";
import { colorWheel } from "./screens/wheel";
import { derivePalette, isCustomColor, normalizeCustom } from "../core/color";

const state: UiState = {
  mode: "light",
  custom: null,
  wheelOpen: false,
  openNodes: [],
  resetScroll: false,
  animate: false,
  session: null,
  votes: {},
  topics: [],
  topicsOn: [],
  topicDraft: "",
  topicError: "",
  view: "main",
  reviewIndex: null,
  selected: [...CATEGORIES],
  useAi: true,
  hasKey: false,
  hostedAi: PROXY.url !== "",
  low: "",
  high: "",
  formError: "",
  status: null,
  settingsMessage: "",
  focus: null,
};

/** Start preparing AI questions in the background, so the first one is ready sooner. */
function warmAi(): void {
  const sel = selection();
  if (state.useAi && (state.hasKey || state.hostedAi) && (sel.categories.length > 0 || sel.topics.length > 0)) {
    void ask<StatusResponse>({ type: "prefill", ...sel });
  }
}

/** Ask the service worker. Returns null if it can't be reached. */
async function ask<T>(request: Request): Promise<T | null> {
  try {
    return (await chrome.runtime.sendMessage(request)) as T;
  } catch {
    return null;
  }
}

function persist(session: Session): void {
  state.session = session;
  void saveSession(session);
}

async function chooseQuestion(session: Session): Promise<{ question: Question; notice?: string }> {
  let notice: string | undefined;
  if (session.useAi && (state.hasKey || state.hostedAi)) {
    const response = await ask<QuestionResponse>({ type: "getQuestion", categories: session.categories, topics: session.topics ?? [] });
    if (response?.ok) return { question: response.question };
    notice = fallbackNotice(response && !response.ok ? response.reason : "error") || undefined;
  }
  const bank = loadBank();
  const asked = session.entries.map((e) => e.questionId);
  // With only custom topics chosen there is no category to draw a built-in question from, so any will do.
  const pool = session.categories.length > 0 ? session.categories : [...CATEGORIES];
  const question = pickBankQuestion(bank, pool, asked) ?? bank[0];
  if (!question) throw new Error("The built-in question bank is empty.");
  return notice ? { question, notice } : { question };
}

/** What to prepare AI questions for: the chosen categories and topics, or everything if nothing is chosen. */
function selection(): { categories: Category[]; topics: string[] } {
  const topics = state.hasKey || state.hostedAi ? state.topicsOn : [];
  if (state.selected.length === 0 && topics.length === 0) return { categories: [...CATEGORIES], topics: [] };
  return { categories: state.selected, topics };
}

async function refreshStatus(): Promise<void> {
  state.status = await ask<StatusResponse>({ type: "status", ...selection() });
}

/** Collapse the "how it adds up" details when moving to a new question or game. */
function savePreferences(): void {
  void savePrefs({
    categories: state.selected,
    useAi: state.useAi,
    topics: state.topics,
    topicsOn: state.topicsOn,
    mode: state.mode,
    ...(state.custom ? { custom: state.custom } : {}),
  });
}

const THEME_VARS = ["--accent", "--accent-text", "--accent-ink", "--accent-soft", "--bg", "--surface", "--line"] as const;

/** Applies the player's wheel color (if any) as CSS variables; otherwise the stylesheet's colors show. */
function applyTheme(): void {
  const root = document.documentElement;
  for (const name of THEME_VARS) root.style.removeProperty(name);
  if (!state.custom) return;
  const p = derivePalette(state.custom.hue, state.custom.strength, state.mode);
  root.style.setProperty("--accent", p.accent);
  root.style.setProperty("--accent-text", p.accentText);
  root.style.setProperty("--accent-ink", p.accentInk);
  root.style.setProperty("--accent-soft", p.accentSoft);
  root.style.setProperty("--bg", p.bg);
  if (p.surface) root.style.setProperty("--surface", p.surface);
  if (p.line) root.style.setProperty("--line", p.line);
}

function resetReveal(): void {
  state.openNodes = [];
  state.resetScroll = true;
}

const actions: Actions = {
  toggleMode() {
    state.mode = state.mode === "dark" ? "light" : "dark";
    state.focus = "#mode-btn";
    savePreferences();
    render();
  },

  toggleWheel() {
    state.wheelOpen = !state.wheelOpen;
    state.focus = state.wheelOpen ? ".wheel" : "#wheel-btn";
    render();
  },

  previewCustom(hue, strength) {
    state.custom = normalizeCustom({ hue, strength });
    applyTheme();
  },

  commitCustom() {
    savePreferences();
    render();
  },

  resetColor() {
    state.custom = null;
    state.focus = ".wheel";
    savePreferences();
    render();
  },

  toggleNode(index) {
    state.openNodes = state.openNodes.includes(index) ? state.openNodes.filter((i) => i !== index) : [...state.openNodes, index];
    state.focus = `[data-node="${index}"]`;
    render();
  },

  toggleCategory(category) {
    state.selected = state.selected.includes(category)
      ? state.selected.filter((c) => c !== category)
      : CATEGORIES.filter((c) => c === category || state.selected.includes(c));
    state.focus = `[data-cat="${category}"]`;
    warmAi();
    render();
  },

  setUseAi(value) {
    state.useAi = value;
    state.focus = "#use-ai";
    savePreferences();
    warmAi();
    render();
  },

  addTopic() {
    const topic = cleanTopic(state.topicDraft);
    if (topic === null) state.topicError = TOPIC_RULES;
    else if (state.topics.some((t) => sameTopic(t, topic))) state.topicError = "You already added that topic.";
    else if (state.topics.length >= MAX_TOPICS) state.topicError = `You can have up to ${MAX_TOPICS} topics. Remove one first.`;
    else {
      state.topics = [...state.topics, topic];
      state.topicsOn = [...state.topicsOn, topic];
      state.topicDraft = "";
      state.topicError = "";
      savePreferences();
      warmAi();
    }
    state.focus = "#topic-input";
    render();
  },

  setTopicDraft(text) {
    state.topicDraft = text; // no redraw: the player is typing
  },

  toggleTopic(topic) {
    state.topicsOn = state.topicsOn.includes(topic) ? state.topicsOn.filter((t) => t !== topic) : [...state.topicsOn, topic];
    state.focus = `[data-topic="${topic}"]`;
    savePreferences();
    warmAi();
    render();
  },

  removeTopic(topic) {
    state.topics = state.topics.filter((t) => t !== topic);
    state.topicsOn = state.topicsOn.filter((t) => t !== topic);
    state.topicError = "";
    state.focus = "#topic-input";
    savePreferences();
    render();
  },

  async start() {
    const useAi = state.useAi && (state.hasKey || state.hostedAi);
    const topics = useAi ? [...state.topicsOn] : []; // custom topics need the AI
    if (state.selected.length === 0 && topics.length === 0) return;
    savePreferences();
    persist(startSession([...state.selected], useAi, Date.now(), topics));
    resetReveal();
    state.low = "";
    state.high = "";
    state.formError = "";
    await actions.next();
  },

  reveal() {
    if (!state.session) return;
    persist(revealHint(state.session));
    state.focus = "#hint-btn:not(:disabled)|#low";
    render();
  },

  setDraft(low, high) {
    state.low = low;
    state.high = high;
    if (state.session) persist(setDraft(state.session, low, high));
  },

  submit() {
    const session = state.session;
    if (!session) return;
    const low = parseNumberInput(state.low);
    const high = parseNumberInput(state.high);
    const check = checkRange(low, high);
    if (!check.ok || low === null || high === null) {
      // Blocked submits are not attempts: nothing is recorded.
      state.formError = check.ok ? "" : check.message;
      state.focus = "#low";
      render();
      return;
    }
    state.formError = "";
    persist(submitAnswer(session, { low, high }));
    state.resetScroll = true;
    state.animate = true;
    render();
  },

  async next() {
    const session = state.session;
    if (!session) return;
    const { question, notice } = await chooseQuestion(session);
    persist(beginQuestion(session, question, notice));
    resetReveal();
    state.low = "";
    state.high = "";
    state.formError = "";
    render();
  },

  end() {
    if (!state.session) return;
    persist(endSession(state.session));
    state.resetScroll = true;
    state.animate = true;
    render();
  },

  vote(id, value) {
    const previous = state.votes[id] ?? 0;
    const next = previous === value ? 0 : value;
    if (next === 0) delete state.votes[id];
    else state.votes[id] = next;
    void setVote(id, next);
    void ask<{ ok: boolean }>({ type: "vote", id, vote: next, previous });
    state.focus = `[data-vote="${value}"]`;
    render();
  },

  openReview(index) {
    const entry = state.session?.entries[index];
    if (!entry?.question) return;
    state.reviewIndex = index;
    resetReveal();
    render();
  },

  closeReview() {
    const index = state.reviewIndex;
    state.reviewIndex = null;
    resetReveal();
    state.focus = index === null ? null : `[data-review-row="${index}"]`;
    render();
  },

  async newGame() {
    state.reviewIndex = null;
    await clearSession();
    resetReveal();
    state.session = null;
    state.low = "";
    state.high = "";
    state.formError = "";
    render();
  },

  async openSettings() {
    state.view = "settings";
    state.resetScroll = true;
    state.settingsMessage = "";
    render();
    await refreshStatus();
    if (state.view === "settings") render();
  },

  closeSettings() {
    state.view = "main";
    state.resetScroll = true;
    render();
  },

  async saveKey(value) {
    const key = value.trim();
    if (key === "") {
      state.settingsMessage = "Paste a key first.";
    } else if (/\s/.test(key)) {
      state.settingsMessage = "A key has no spaces. Check what you pasted.";
    } else {
      await setApiKey(key);
      state.hasKey = true;
      state.settingsMessage = "Key saved. Preparing AI questions in the background...";
      void ask<StatusResponse>({ type: "prefill", ...selection() });
    }
    render();
    await refreshStatus();
    if (state.view === "settings") render();
  },

  async clearKey() {
    await clearApiKey();
    state.hasKey = false;
    state.useAi = false;
    state.status = null;
    state.settingsMessage = "Key removed.";
    render();
  },
};

const ctx: Ctx = { state, actions };

function currentScreen(): HTMLElement {
  if (state.view === "settings") return settingsScreen(ctx);
  const session = state.session;
  if (!session) return homeScreen(ctx);
  switch (phaseOf(session)) {
    case "summary":
      return state.reviewIndex === null ? summaryScreen(ctx) : reviewScreen(ctx);
    case "result":
      return resultScreen(ctx);
    case "playing":
      return playScreen(ctx);
  }
}

function applyFocus(root: HTMLElement): void {
  const selectors = state.focus ? state.focus.split("|") : [];
  state.focus = null;
  for (const selector of [...selectors, "[data-autofocus]"]) {
    const el = root.querySelector<HTMLElement>(selector);
    if (el && !(el as HTMLButtonElement).disabled) {
      el.focus({ preventScroll: true });
      return;
    }
  }
}

export function render(): void {
  const root = document.getElementById("app");
  if (!root) return;
  const header = h(
    "header",
    { class: "top" },
    h("span", { class: "brand" }, h("img", { class: "brand-mark", src: "icons/icon-48.png", alt: "", width: 24, height: 24 }), "Guesstimate"),
    h(
      "div",
      { class: "top-actions" },
      // Shows the icon of the mode you'll switch TO: a moon in light mode, a sun in dark mode.
      h(
        "button",
        {
          class: "icon-btn",
          type: "button",
          id: "mode-btn",
          "aria-label": state.mode === "dark" ? "Switch to light mode" : "Switch to dark mode",
          title: state.mode === "dark" ? "Switch to light mode" : "Switch to dark mode",
          onclick: () => actions.toggleMode(),
        },
        state.mode === "dark" ? sunIcon() : moonIcon(),
      ),
      h(
        "button",
        {
          class: "icon-btn",
          type: "button",
          id: "wheel-btn",
          "aria-label": "Choose a color",
          "aria-expanded": String(state.wheelOpen),
          title: "Choose a color",
          onclick: () => actions.toggleWheel(),
        },
        h("span", { class: "wheel-icon", "aria-hidden": "true" }),
      ),
      state.view === "main"
        ? h("button", { class: "btn small-btn", type: "button", onclick: () => void actions.openSettings() }, "Settings")
        : null,
    ),
  );
  const main = h("main", { class: "content" }, currentScreen());
  state.animate = false; // animations play on one render only
  const footer = h("footer", { class: "foot" }, DISCLAIMER);
  document.documentElement.dataset["mode"] = state.mode;
  applyTheme();
  // Keep the scroll position when a step is expanded; start at the top on a new screen.
  const scrollers = [".content", ".result-body"];
  const previous = scrollers.map((s) => root.querySelector<HTMLElement>(s)?.scrollTop ?? 0);
  const pop = state.wheelOpen
    ? h(
        "div",
        {
          class: "color-pop",
          role: "dialog",
          "aria-label": "Choose a color",
          onkeydown: (e: Event) => {
            if ((e as KeyboardEvent).key === "Escape") actions.toggleWheel();
          },
        },
        colorWheel({ state, actions }),
        h("p", { class: "small muted" }, "Drag on the wheel. Text stays readable."),
        h(
          "div",
          { class: "row" },
          h("button", { class: "btn small-btn", type: "button", onclick: () => actions.resetColor() }, "Reset"),
          h("button", { class: "btn primary small-btn", type: "button", onclick: () => actions.toggleWheel() }, "Done"),
        ),
      )
    : null;
  root.replaceChildren(header, main, footer, ...(pop ? [pop] : []));
  scrollers.forEach((s, i) => {
    const el = root.querySelector<HTMLElement>(s);
    if (el) el.scrollTop = state.resetScroll ? 0 : (previous[i] ?? 0);
  });
  state.resetScroll = false;
  applyFocus(root);
}

const insideWheel = (target: EventTarget | null): boolean => target instanceof Element && target.closest(".color-pop, #wheel-btn") !== null;

/**
 * Close the color wheel when the player clicks anywhere else. The popover is
 * removed directly instead of redrawing the page, so the click lands normally
 * and focus stays on whatever they clicked (a redraw would pull it away).
 */
function closeWheelOnOutsideClick(): void {
  let pressedInside = false;
  document.addEventListener("pointerdown", (e) => (pressedInside = insideWheel(e.target)), true);
  document.addEventListener("click", (e) => {
    // A drag that starts on the wheel and ends outside it still counts as inside.
    if (!state.wheelOpen || pressedInside || insideWheel(e.target)) return;
    state.wheelOpen = false;
    document.querySelector(".color-pop")?.remove();
    document.querySelector("#wheel-btn")?.setAttribute("aria-expanded", "false");
  });
}

export async function init(): Promise<void> {
  closeWheelOnOutsideClick();
  // Follow the OS right away so a dark-mode user doesn't see a light flash.
  state.mode = systemMode();
  document.documentElement.dataset["mode"] = state.mode;
  const [session, prefs, key, votes] = await Promise.all([loadSession(), loadPrefs(), getApiKey(), getVotes()]);
  state.votes = votes;
  state.hasKey = key !== undefined;
  if (prefs) {
    const valid = CATEGORIES.filter((c) => prefs.categories.includes(c));
    if (valid.length > 0) state.selected = valid;
    state.topics = cleanTopics(prefs.topics);
    state.topicsOn = cleanTopics(prefs.topicsOn).filter((t) => state.topics.some((x) => sameTopic(x, t)));
    state.useAi = prefs.useAi;
    if (isColorMode(prefs.mode)) state.mode = prefs.mode;
    if (isCustomColor(prefs.custom)) state.custom = normalizeCustom(prefs.custom);
  }
  if (session) {
    state.session = session;
    state.low = session.current?.draft?.low ?? "";
    state.high = session.current?.draft?.high ?? "";
  }
  render();
  warmAi();
  if (session && !session.ended && !session.current) await actions.next();
}
