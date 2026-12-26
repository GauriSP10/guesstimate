// Background service worker. The ONLY place that talks to the Groq API, so
// the key is read here and never sent to the popup or logged.
import { isVote } from "../core/pool";
import { cleanTopics } from "../core/topics";
import { PROXY } from "../config";
import { PoolClient } from "../llm/pool-client";
import type { Request } from "../messages";
import { cleanCategories, getStatus, startFill, takeQuestion } from "./prefill";

// Clicking the toolbar icon opens the game in Chrome's side panel. Unlike a
// popup, the side panel stays open when you switch tabs.
chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {
  // Older Chrome without side panel support: nothing to do.
});

async function handle(message: Request): Promise<unknown> {
  if (message.type === "vote") {
    // Only sent to the shared pool; the player's own copy is kept by the panel.
    if (typeof message.id === "string" && message.id.length <= 100 && isVote(message.vote) && isVote(message.previous)) {
      await new PoolClient({ url: PROXY.url }).vote(message.id, message.vote, message.previous);
    }
    return { ok: true };
  }
  const categories = cleanCategories((message as { categories?: unknown }).categories);
  // Topics are typed by the player, so they are cleaned again here before they get near a prompt.
  const topics = cleanTopics((message as { topics?: unknown }).topics);
  switch (message.type) {
    case "getQuestion":
      return takeQuestion(categories, topics);
    case "prefill":
      if (categories.length > 0 || topics.length > 0) void startFill(categories, topics);
      return getStatus(categories, topics);
    case "status":
      return getStatus(categories, topics);
  }
}

chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  // Only accept messages from our own extension pages.
  if (sender.id !== chrome.runtime.id) return false;
  if (typeof message !== "object" || message === null || !("type" in message)) return false;

  handle(message as Request)
    .then(sendResponse)
    .catch(() => sendResponse({ ok: false, reason: "error", message: "Unexpected error." }));
  return true; // respond asynchronously
});
