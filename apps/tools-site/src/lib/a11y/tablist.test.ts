import { describe, expect, it } from "vitest";
import { getTablistTargetIndex } from "./tablist";

const enabled = [true, true, false, false, false];

describe("getTablistTargetIndex", () => {
  it("moves forward and backward, wrapping past disabled tabs", () => {
    expect(getTablistTargetIndex("ArrowRight", 0, enabled)).toBe(1);
    expect(getTablistTargetIndex("ArrowDown", 1, enabled)).toBe(0);
    expect(getTablistTargetIndex("ArrowLeft", 0, enabled)).toBe(1);
    expect(getTablistTargetIndex("ArrowUp", 1, enabled)).toBe(0);
  });

  it("jumps to the first and last enabled tab", () => {
    expect(getTablistTargetIndex("Home", 1, enabled)).toBe(0);
    expect(getTablistTargetIndex("End", 0, enabled)).toBe(1);
    expect(getTablistTargetIndex("Home", 2, [false, true, true])).toBe(1);
  });

  it("ignores other keys and lists without an enabled tab", () => {
    expect(getTablistTargetIndex("Enter", 0, enabled)).toBeNull();
    expect(getTablistTargetIndex("ArrowRight", 0, [false, false])).toBeNull();
    expect(getTablistTargetIndex("ArrowRight", 0, [])).toBeNull();
  });
});
