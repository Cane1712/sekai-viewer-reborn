import { afterEach, describe, expect, it, vi } from "vitest";
import { makeRegionChartKey } from "#tools/lib/music-recommender.js";
import { clearMetadataCache } from "#tools/lib/server/metadata-cache.js";
import { createMusicNoteCountLoader } from "./music-note-counts";

afterEach(() => clearMetadataCache());

describe("createMusicNoteCountLoader", () => {
  it("reads one count per chart", async () => {
    const fetchTable = vi.fn(async () => [
      { musicId: 1, musicDifficulty: "Expert", totalNoteCount: 777 },
      { musicId: 2, musicDifficulty: "master", totalNoteCount: "x" }
    ]);
    const counts = await createMusicNoteCountLoader(fetchTable)("jp");
    expect(fetchTable).toHaveBeenCalledWith("jp", "musicDifficulties");
    expect([...(counts ?? [])]).toEqual([[makeRegionChartKey(1, "expert"), 777]]);
  });

  it("waits a minute before asking again for a table it could not read", async () => {
    let clock = 0;
    const fetchTable = vi.fn(async () => null);
    const load = createMusicNoteCountLoader(fetchTable, () => clock);

    expect(await load("jp")).toBeNull();
    clock = 59_999;
    expect(await load("jp")).toBeNull();
    expect(fetchTable).toHaveBeenCalledTimes(1);
    // Another region has its own wait.
    await load("en");
    expect(fetchTable).toHaveBeenCalledTimes(2);

    clock = 60_000;
    await load("jp");
    expect(fetchTable).toHaveBeenCalledTimes(3);
  });
});
