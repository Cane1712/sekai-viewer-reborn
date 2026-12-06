import { describe, expect, it } from "vitest";
import {
  getMusicDifficultyClass,
  getNoteCountShare,
  MUSIC_DIFFICULTY_ORDER,
  sortByMusicDifficulty
} from "./music-difficulty.js";

describe("sortByMusicDifficulty", () => {
  it("sorts into game order and puts unknown difficulties last", () => {
    const items = [
      { difficulty: "append" },
      { difficulty: "future" },
      { difficulty: "easy" },
      { difficulty: "master" },
      { difficulty: "legacy" },
      { difficulty: "normal" }
    ];

    expect(sortByMusicDifficulty(items).map((item) => item.difficulty)).toEqual([
      "easy",
      "normal",
      "master",
      "append",
      "future",
      "legacy"
    ]);
  });

  it("returns a copy and leaves the input alone", () => {
    const items = [{ difficulty: "hard" }, { difficulty: "easy" }];
    const sorted = sortByMusicDifficulty(items);

    expect(sorted).not.toBe(items);
    expect(items.map((item) => item.difficulty)).toEqual(["hard", "easy"]);
  });
});

describe("getMusicDifficultyClass", () => {
  it("maps every known difficulty to its colour class", () => {
    expect(MUSIC_DIFFICULTY_ORDER.map(getMusicDifficultyClass)).toEqual([
      "music-difficulty-easy",
      "music-difficulty-normal",
      "music-difficulty-hard",
      "music-difficulty-expert",
      "music-difficulty-master",
      "music-difficulty-append"
    ]);
  });

  it("leaves unknown difficulties on the neutral badge colours", () => {
    expect(getMusicDifficultyClass("future")).toBe("");
  });
});

describe("getNoteCountShare", () => {
  it("returns the rounded share of the largest count", () => {
    expect(getNoteCountShare(1802, 1802)).toBe(100);
    expect(getNoteCountShare(912, 1802)).toBe(51);
    expect(getNoteCountShare(0, 1802)).toBe(0);
  });

  it("clamps counts outside the range", () => {
    expect(getNoteCountShare(2000, 1000)).toBe(100);
    expect(getNoteCountShare(-5, 1000)).toBe(0);
  });

  it("returns 0 without a usable maximum", () => {
    expect(getNoteCountShare(10, 0)).toBe(0);
    expect(getNoteCountShare(10, Number.NaN)).toBe(0);
    expect(getNoteCountShare(Number.POSITIVE_INFINITY, 10)).toBe(0);
  });
});
