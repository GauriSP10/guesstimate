import type { Category } from "../config";
import type { Session } from "../core/session";
import type { StatusResponse } from "../messages";
import type { ColorMode } from "./mode";

export interface UiState {
  mode: ColorMode;
  /** Color picked on the wheel (hue in degrees, strength 0.25..1), or null for the default colors. */
  custom: { hue: number; strength: number } | null;
  /** Whether the color wheel popover is showing. */
  wheelOpen: boolean;
  /** Indexes of chain steps that are expanded. */
  openNodes: number[];
  /** Set by actions that change screen, so the next render starts at the top. */
  resetScroll: boolean;
  /** True for exactly one render after an answer or session end, so the Lottie plays once. */
  animate: boolean;
  session: Session | null;
  /** This player's recommend for each AI question they have voted on (1 yes, -1 no). */
  votes: Record<string, 1 | -1>;
  view: "main" | "settings";
  /** Custom topics the player added, which are switched on, and the text box. */
  topics: string[];
  topicsOn: string[];
  topicDraft: string;
  topicError: string;
  /** Which finished question is open from the summary (index into session.entries), or null. */
  reviewIndex: number | null;
  selected: Category[];
  useAi: boolean;
  /** The player saved a key of their own. */
  hasKey: boolean;
  /** A hosted proxy is configured, so AI questions work without a key. */
  hostedAi: boolean;
  /** Raw text in the low/high boxes. */
  low: string;
  high: string;
  formError: string;
  status: StatusResponse | null;
  settingsMessage: string;
  /** CSS selector to focus after the next render (otherwise [data-autofocus]). */
  focus: string | null;
}

export interface Actions {
  toggleMode(): void;
  toggleWheel(): void;
  resetColor(): void;
  /** Live update while dragging the wheel: no redraw, so the drag is not interrupted. */
  previewCustom(hue: number, strength: number): void;
  /** Save the wheel choice (when the drag or key press ends). */
  commitCustom(): void;
  toggleNode(index: number): void;
  toggleCategory(category: Category): void;
  setUseAi(value: boolean): void;
  start(): Promise<void>;
  reveal(): void;
  setDraft(low: string, high: string): void;
  submit(): void;
  next(): Promise<void>;
  end(): void;
  newGame(): Promise<void>;
  addTopic(): void;
  setTopicDraft(text: string): void;
  toggleTopic(topic: string): void;
  removeTopic(topic: string): void;
  openReview(index: number): void;
  /** Recommend (1) or not (-1) a question; choosing the same again takes it back. */
  vote(id: string, value: 1 | -1): void;
  closeReview(): void;
  openSettings(): Promise<void>;
  closeSettings(): void;
  saveKey(value: string): Promise<void>;
  clearKey(): Promise<void>;
}

export interface Ctx {
  state: UiState;
  actions: Actions;
}
