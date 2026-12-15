import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getMusicsByRegionByIdDifficulties, fetchMusicCatalog } = vi.hoisted(() => ({
  getMusicsByRegionByIdDifficulties: vi.fn(),
  fetchMusicCatalog: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({ getMusicsByRegionByIdDifficulties }));
vi.mock("#content/lib/server/music-list.js", () => ({ fetchMusicCatalog }));

import { noteCountKey } from "./music-meta";
import {
  fetchMusicMetaRecords,
  fetchMusicMetaSongs,
  getMusicNoteCounts,
  loadMusicMetaTable
} from "./music-meta-data";

const counts = { data: { items: [{ musicDifficulty: "master", totalNoteCount: 1147 }] } };

describe("music note counts", () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    getMusicsByRegionByIdDifficulties.mockReset();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("reads the counts again a minute after every lookup failed", async () => {
    getMusicsByRegionByIdDifficulties.mockResolvedValue({ error: { status: 503 } });
    const read = () => getMusicNoteCounts("https://master-api.test", "en", [1, 2], 1000);

    expect(await read()).toBeNull();
    expect(await read()).toBeNull();
    expect(getMusicsByRegionByIdDifficulties).toHaveBeenCalledTimes(2);

    getMusicsByRegionByIdDifficulties.mockResolvedValue(counts);
    vi.setSystemTime(Date.now() + 61_000);

    expect((await read())?.get(noteCountKey(1, "master"))).toBe(1147);
    expect(getMusicsByRegionByIdDifficulties).toHaveBeenCalledTimes(4);
  });

  it("keeps a table with some counts for hours", async () => {
    getMusicsByRegionByIdDifficulties
      .mockResolvedValueOnce(counts)
      .mockRejectedValueOnce(new Error("down"));
    const read = () => getMusicNoteCounts("https://master-api.test", "kr", [1, 2], 1000);

    expect((await read())?.size).toBe(1);
    vi.setSystemTime(Date.now() + 61_000);
    expect((await read())?.size).toBe(1);
    expect(getMusicsByRegionByIdDifficulties).toHaveBeenCalledTimes(2);
  });
});

describe("music note count lookups", () => {
  beforeEach(() => {
    getMusicsByRegionByIdDifficulties.mockReset();
  });

  it("skips rows without a difficulty or a finite count, and a payload without items", async () => {
    getMusicsByRegionByIdDifficulties
      .mockResolvedValueOnce({
        data: {
          items: [
            { musicDifficulty: "expert", totalNoteCount: 800 },
            { musicDifficulty: 3, totalNoteCount: 1 },
            { musicDifficulty: "hard", totalNoteCount: "500" }
          ]
        }
      })
      .mockResolvedValueOnce({ data: {} });
    const counts = await getMusicNoteCounts("https://master-api.test", "tw", [1, 2], 1000);
    expect(counts && [...counts.entries()]).toEqual([[noteCountKey(1, "expert"), 800]]);
    expect(getMusicsByRegionByIdDifficulties).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test",
      path: { region: "tw", id: "1" }
    });
  });

  it("answers an empty table for no songs", async () => {
    const counts = await getMusicNoteCounts("https://master-api.test", "cn", [], 1000);
    expect(counts?.size).toBe(0);
    expect(getMusicsByRegionByIdDifficulties).not.toHaveBeenCalled();
  });

  it("answers not ready when the lookups take longer than the wait, then shares them", async () => {
    let finish: (value: unknown) => void = () => {};
    getMusicsByRegionByIdDifficulties.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve;
      })
    );
    const read = (waitMs: number) =>
      getMusicNoteCounts("https://master-api.test", "slow", [1], waitMs);
    expect(await read(0)).toBeNull();
    const second = read(1000);
    finish(counts);
    expect((await second)?.get(noteCountKey(1, "master"))).toBe(1147);
    expect(getMusicsByRegionByIdDifficulties).toHaveBeenCalledTimes(1);
  });
});

const metaRecord = (musicId: number, difficulty: string) => ({
  music_id: musicId,
  difficulty,
  music_time: 120,
  event_rate: 100,
  base_score: 1,
  fever_score: 0.5
});

describe("music meta records", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("rejects when the file cannot be read or holds no records, and does not keep that", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 404 }));
    await expect(fetchMusicMetaRecords("https://assets.test")).rejects.toThrow(
      "Failed to load music_metas.json."
    );
    fetchMock.mockResolvedValueOnce(Response.json([{ music_id: "1" }]));
    await expect(fetchMusicMetaRecords("https://assets.test")).rejects.toThrow(
      "music_metas.json holds no records."
    );
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("reads the records once for concurrent and later callers", async () => {
    fetchMock.mockResolvedValue(Response.json([metaRecord(1, "master")]));
    const [first, second] = await Promise.all([
      fetchMusicMetaRecords("https://assets.test"),
      fetchMusicMetaRecords("https://assets.test")
    ]);
    expect(first).toEqual([
      {
        musicId: 1,
        difficulty: "master",
        musicTime: 120,
        eventRate: 100,
        baseScore: 1,
        feverScore: 0.5
      }
    ]);
    expect(second).toBe(first);
    expect(await fetchMusicMetaRecords("https://assets.test")).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain("music_metas.json");
  });
});

describe("music meta songs and table", () => {
  beforeEach(() => {
    getMusicsByRegionByIdDifficulties.mockReset();
    fetchMusicCatalog.mockReset();
    fetchMusicCatalog.mockResolvedValue([
      {
        id: "1",
        title: "Song One",
        difficulties: ["MASTER", "EXPERT"],
        difficultyLevels: [
          { difficulty: "master", level: "30" },
          { difficulty: "append", level: "n/a" }
        ]
      },
      { id: "x", title: "Bad id", difficulties: [], difficultyLevels: [] }
    ]);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads each released song's difficulties and play levels", async () => {
    expect(await fetchMusicMetaSongs("https://master-api.test", "jp")).toEqual([
      {
        id: 1,
        title: "Song One",
        levels: new Map([
          ["master", 30],
          ["expert", null],
          ["append", null]
        ])
      }
    ]);
    expect(fetchMusicCatalog).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      false,
      false,
      [],
      [],
      ""
    );
  });

  it("joins the records with the songs and the note counts of songs that have metas", async () => {
    // Answers the records unless an earlier test already left them cached.
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json([metaRecord(1, "master")]))
    );
    getMusicsByRegionByIdDifficulties.mockResolvedValue(counts);
    const table = await loadMusicMetaTable(
      "https://assets.test",
      "https://master-api.test",
      "table"
    );
    expect(table.noteCountsReady).toBe(true);
    expect(table.rows).toEqual([
      expect.objectContaining({ musicId: 1, difficulty: "master", title: "Song One" })
    ]);
    expect(getMusicsByRegionByIdDifficulties).toHaveBeenCalledTimes(1);
  });
});
