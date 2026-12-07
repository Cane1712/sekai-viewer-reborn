import { describe, expect, it } from "vitest";
import {
  focusRing,
  getCatalogTabClass,
  getCharacterChipClass,
  getStudioStatusPillClass
} from "./model-browser";

describe("model browser classes", () => {
  it("marks the active tab and chip and keeps the focus ring and 44px height", () => {
    expect(getCatalogTabClass(true)).toContain("tab-active");
    expect(getCatalogTabClass(false)).not.toContain("tab-active");
    expect(getCharacterChipClass(true)).toContain("btn-primary");
    expect(getCharacterChipClass(false)).toContain("btn-ghost");
    for (const value of [getCatalogTabClass(true), getCharacterChipClass(false)]) {
      expect(value).toContain("min-h-11");
      expect(value).toContain(focusRing);
    }
  });

  it.each([
    ["loading", "badge-info"],
    ["ready", "badge-success"],
    ["unavailable", "badge-warning"],
    ["error", "badge-error"]
  ] as const)("gives the %s status pill its tone", (tone, expected) => {
    expect(getStudioStatusPillClass(tone)).toContain(expected);
  });
});
