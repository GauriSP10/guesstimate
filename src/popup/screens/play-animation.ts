import type { Ctx } from "../ctx";
import { h } from "../dom";
import { playOnce, type AnimationName } from "../lottie";

/**
 * A small box that plays a Lottie once, only on the render right after an
 * answer (so expanding a step later doesn't replay it). `fallback` is shown
 * otherwise, or when motion is reduced.
 */
export function animatedBadge(
  { state }: Ctx,
  name: AnimationName,
  className: string,
  fallback: Node | null,
): HTMLElement {
  const box = h("span", { class: `lottie ${className}`, "aria-hidden": "true" }, fallback);
  if (!state.animate) return box;

  queueMicrotask(() => {
    // By now the screen is in the page. Swap the static icon for the animation.
    if (!box.isConnected) return;
    const holder = h("span", { class: "lottie-stage" });
    box.append(holder);
    if (playOnce(holder, name)) box.classList.add("playing");
    else holder.remove();
  });
  return box;
}
