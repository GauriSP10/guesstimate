import lottie from "lottie-web/build/player/lottie_light";
import passAnimation from "./animations/pass.json";
import failAnimation from "./animations/fail.json";
import sparkleAnimation from "./animations/sparkle.json";
import heroAnimation from "./animations/hero.json";

export type AnimationName = "pass" | "fail" | "sparkle" | "hero";

const FILES: Record<AnimationName, unknown> = {
  pass: passAnimation,
  fail: failAnimation,
  sparkle: sparkleAnimation,
  hero: heroAnimation,
};

/**
 * Play a Lottie animation once inside `container`. Returns false (and does
 * nothing) when the player prefers reduced motion, or if anything goes wrong,
 * so callers can keep showing their static fallback.
 */
export function playOnce(container: HTMLElement, name: AnimationName): boolean {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    lottie.loadAnimation({
      container,
      renderer: "svg",
      loop: false,
      autoplay: true,
      // lottie edits the data it is given, so hand it a copy.
      animationData: structuredClone(FILES[name]),
      rendererSettings: { preserveAspectRatio: "xMidYMid meet" },
    });
    return true;
  } catch {
    return false;
  }
}
