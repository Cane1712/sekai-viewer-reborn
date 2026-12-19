import { describe, expect, it } from "vitest";
import { clearRows, clearTallies, type ClearSong } from "./clears.js";

const songs: ClearSong[] = [
  { id: 1, title: "A", unit: null, levels: [{ difficulty: "master", level: 30 }] },
  {
    id: 2,
    title: "B",
    unit: null,
    levels: [
      { difficulty: "master", level: 32 },
      { difficulty: "append", level: 33 }
    ]
  },
  { id: 3, title: "C", unit: null, levels: [{ difficulty: "master", level: 30 }] }
];
const clears = {
  "1/master": { mark: 3 as const, updatedAt: 1 },
  "2/master": { mark: 2 as const, updatedAt: 1 }
};

describe("clears", () => {
  it("counts each difficulty's songs at or above each mark", () => {
    const master = clearTallies(songs, clears).find((tally) => tally.difficulty === "master");
    expect(master).toEqual({
      difficulty: "master",
      total: 3,
      cleared: 2,
      fullCombo: 2,
      allPerfect: 1
    });
    expect(clearTallies(songs, clears).find((tally) => tally.difficulty === "append")?.total).toBe(
      1
    );
  });

  it("lists a difficulty's songs hardest first and filters out what is done", () => {
    expect(clearRows(songs, clears, "master", "all").map((row) => row.song.id)).toEqual([2, 3, 1]);
    expect(clearRows(songs, clears, "master", "notFullCombo").map((row) => row.song.id)).toEqual([
      3
    ]);
    expect(clearRows(songs, clears, "master", "notAllPerfect").map((row) => row.song.id)).toEqual([
      2, 3
    ]);
  });
});
