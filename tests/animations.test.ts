import { describe, expect, it } from "vitest";
import fail from "../src/popup/animations/fail.json";
import pass from "../src/popup/animations/pass.json";
import sparkle from "../src/popup/animations/sparkle.json";
import hero from "../src/popup/animations/hero.json";

interface Layer {
  ind: number;
  ty: number;
  cl?: string;
  parent?: number;
  ip: number;
  op: number;
  ks: Record<string, unknown>;
  shapes?: unknown[];
}
interface Animation {
  v: string;
  fr: number;
  ip: number;
  op: number;
  w: number;
  h: number;
  layers: Layer[];
}

const files: [string, Animation][] = [
  ["pass", pass as unknown as Animation],
  ["fail", fail as unknown as Animation],
  ["sparkle", sparkle as unknown as Animation],
  ["hero", hero as unknown as Animation],
];

describe.each(files)("%s.json", (_name, a) => {
  it("is a well-formed Lottie file", () => {
    expect(a.v).toBeTruthy();
    expect(a.fr).toBeGreaterThan(0);
    expect(a.op).toBeGreaterThan(a.ip);
    expect(a.w).toBeGreaterThan(0);
    expect(a.h).toBeGreaterThan(0);
    expect(a.layers.length).toBeGreaterThan(0);
  });

  it("has unique layer ids and valid parents", () => {
    const ids = a.layers.map((l) => l.ind);
    expect(new Set(ids).size).toBe(ids.length);
    for (const l of a.layers) if (l.parent !== undefined) expect(ids).toContain(l.parent);
  });

  it("has transforms and in/out points on every layer, within the animation", () => {
    for (const l of a.layers) {
      expect(l.ks).toHaveProperty("p");
      expect(l.ks).toHaveProperty("s");
      expect(l.ks).toHaveProperty("o");
      expect(l.op).toBeLessThanOrEqual(a.op);
      if (l.ty === 4) expect(l.shapes?.length ?? 0).toBeGreaterThan(0);
    }
  });

  it("uses no expressions (the light player cannot run them, and eval is forbidden)", () => {
    const text = JSON.stringify(a);
    expect(text).not.toContain('"x":"');
    expect(text).not.toContain('"ef"');
  });

  it("only uses the theme-color classes that styles.css recolors", () => {
    const allowed = new Set(["lt-good", "lt-bad", "lt-accent", "lt-on", "lt-surface", "lt-ink", "lt-ring"]);
    for (const l of a.layers) if (l.cl) expect(allowed.has(l.cl)).toBe(true);
  });
});
