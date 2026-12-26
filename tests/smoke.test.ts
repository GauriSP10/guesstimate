import { describe, expect, it } from "vitest";
import { CATEGORIES } from "../src/config";

describe("smoke", () => {
  it("defines the six starting categories", () => {
    expect(CATEGORIES).toHaveLength(6);
    expect(new Set(CATEGORIES).size).toBe(6);
  });
});
