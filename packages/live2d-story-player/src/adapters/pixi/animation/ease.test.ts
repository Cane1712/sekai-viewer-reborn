import { describe, expect, it } from "vitest";
import { parseDotweenEase } from "./ease.js";

describe("parseDotweenEase", () => {
  it.each([
    ["Linear", 0.25],
    ["InQuad", 0.0625],
    ["OutQuad", 0.4375],
    ["InOutQuad", 0.125],
    ["InCubic", 0.015625],
    ["OutCubic", 0.578125],
    ["InOutCubic", 0.0625],
    ["InSine", 1 - Math.cos(Math.PI / 8)],
    ["OutSine", Math.sin(Math.PI / 8)],
    ["InOutSine", -(Math.cos(Math.PI / 4) - 1) / 2]
  ])("maps %s at t = 0.25", (name, expected) => {
    const ease = parseDotweenEase(name);
    expect(ease(0.25)).toBeCloseTo(expected);
    expect(ease(0)).toBeCloseTo(0);
    expect(ease(1)).toBeCloseTo(1);
  });

  it("ignores case and surrounding spaces", () => {
    expect(parseDotweenEase(" outquad ")(0.5)).toBeCloseTo(0.75);
  });

  it.each(["", undefined, null, "OutElastic", "Bogus"])("falls back to Linear for %s", (name) => {
    expect(parseDotweenEase(name)(0.3)).toBeCloseTo(0.3);
  });
});
