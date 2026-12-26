import { DEFAULT_CUSTOM, MAX_STRENGTH, MIN_STRENGTH } from "../../core/color";
import type { Ctx } from "../ctx";
import { h } from "../dom";

/**
 * A color wheel: angle picks the hue, distance from the center picks how
 * vivid it is. Dragging updates the colors live WITHOUT redrawing the screen
 * (a redraw would drop the drag); the choice is saved when you let go.
 * Keyboard: left/right change the hue, up/down change the strength.
 */
export function colorWheel({ state, actions }: Ctx): HTMLElement {
  const cur = (): { hue: number; strength: number } => state.custom ?? DEFAULT_CUSTOM;
  const handle = h("span", { class: "wheel-handle", "aria-hidden": "true" });

  const place = (): void => {
    const { hue, strength } = cur();
    const rad = (hue * Math.PI) / 180;
    handle.style.left = `${50 + Math.sin(rad) * strength * 50}%`;
    handle.style.top = `${50 - Math.cos(rad) * strength * 50}%`;
  };

  const wheel = h(
    "div",
    {
      class: "wheel",
      tabindex: 0,
      role: "slider",
      "aria-label": "Color wheel. Left and right change the color, up and down change how vivid it is.",
      "aria-valuemin": "0",
      "aria-valuemax": "360",
    },
    handle,
  );

  const describe = (): void => {
    wheel.setAttribute("aria-valuenow", String(Math.round(cur().hue)));
    wheel.setAttribute("aria-valuetext", `Hue ${Math.round(cur().hue)} degrees, strength ${Math.round(cur().strength * 100)} percent`);
  };

  const update = (hue: number, strength: number): void => {
    actions.previewCustom(hue, strength);
    place();
    describe();
  };

  const fromPointer = (e: PointerEvent): void => {
    const rect = wheel.getBoundingClientRect();
    const dx = e.clientX - (rect.left + rect.width / 2);
    const dy = e.clientY - (rect.top + rect.height / 2);
    const hue = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360; // 0 at the top, clockwise
    const strength = Math.min(MAX_STRENGTH, Math.max(MIN_STRENGTH, Math.hypot(dx, dy) / (rect.width / 2)));
    update(hue, strength);
  };

  let dragging = false;
  wheel.addEventListener("pointerdown", (e) => {
    dragging = true;
    wheel.setPointerCapture(e.pointerId);
    fromPointer(e);
  });
  wheel.addEventListener("pointermove", (e) => {
    if (dragging) fromPointer(e);
  });
  const finish = (): void => {
    if (!dragging) return;
    dragging = false;
    actions.commitCustom();
  };
  wheel.addEventListener("pointerup", finish);
  wheel.addEventListener("pointercancel", finish);

  let keyed = false;
  wheel.addEventListener("keydown", (e) => {
    const big = e.shiftKey ? 3 : 1;
    const { hue, strength } = cur();
    const moves: Record<string, [number, number]> = {
      ArrowRight: [5 * big, 0],
      ArrowLeft: [-5 * big, 0],
      ArrowUp: [0, 0.05 * big],
      ArrowDown: [0, -0.05 * big],
    };
    const move = moves[e.key];
    if (!move) return;
    e.preventDefault();
    keyed = true;
    update(hue + move[0], strength + move[1]);
  });
  wheel.addEventListener("keyup", () => {
    if (!keyed) return;
    keyed = false;
    state.focus = ".wheel";
    actions.commitCustom();
  });

  place();
  describe();
  return wheel;
}
