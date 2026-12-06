import { describe, expect, it } from "vitest";
import { getHonorGroupMaxLevel } from "./honor-summary";

describe("getHonorGroupMaxLevel", () => {
  it("finds the highest level across every title in the group", () => {
    expect(
      getHonorGroupMaxLevel([
        { levels: [{ level: 1 }, { level: 41 }, { level: 10 }] },
        { levels: [{ level: 25 }] }
      ])
    ).toBe(41);
  });

  it("skips levels without a number", () => {
    expect(getHonorGroupMaxLevel([{ levels: [{ level: null }, { level: 3 }] }])).toBe(3);
    expect(getHonorGroupMaxLevel([{ levels: [{ level: Number.NaN }, { level: 2 }] }])).toBe(2);
  });

  it("gives no level when no title lists one", () => {
    expect(getHonorGroupMaxLevel([])).toBeNull();
    expect(getHonorGroupMaxLevel([{ levels: [] }, { levels: [{ level: null }] }])).toBeNull();
  });
});
