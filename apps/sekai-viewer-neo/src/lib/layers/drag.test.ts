import { describe, expect, it } from "vitest";
import { DISMISS_DISTANCE, dragOffsetFor, pullsSheet, shouldDismiss } from "./drag.js";

describe("drag to dismiss", () => {
  it("closes after a long pull or a quick flick", () => {
    expect(shouldDismiss(DISMISS_DISTANCE, 0)).toBe(true);
    expect(shouldDismiss(40, 0.8)).toBe(true);
  });

  it("springs back after a short, slow pull or a tap", () => {
    expect(shouldDismiss(60, 0.1)).toBe(false);
    expect(shouldDismiss(4, 2)).toBe(false);
  });

  it("follows a downward pull fully and an upward one only a little", () => {
    expect(dragOffsetFor(80)).toBe(80);
    expect(dragOffsetFor(-100)).toBe(-20);
  });

  it("pulls a sheet from its body only at the top, moving mostly down", () => {
    expect(pullsSheet(true, 1, 6)).toBe(true);
    expect(pullsSheet(false, 0, 6)).toBe(false);
    expect(pullsSheet(true, 0, -6)).toBe(false);
    expect(pullsSheet(true, 8, 4)).toBe(false);
  });
});
