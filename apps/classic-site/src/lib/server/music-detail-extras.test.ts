import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sources = vi.hoisted(() => ({
  tables: {} as Record<string, unknown[] | null | Error>,
  getEventsByRegionById: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getEventsByRegionById: sources.getEventsByRegionById
}));
vi.mock("#classic/server/master-db-raw.js", () => ({
  isRawMasterRegion: (region: string) => region !== "cn",
  getRawMasterTableUrl: (region: string, table: string) =>
    `https://raw.test/${region}/${table}.json`,
  fetchRawMasterTable: async (_region: string, table: string) => {
    const value = sources.tables[table];
    if (value instanceof Error) throw value;
    return value ?? null;
  }
}));

import {
  EMPTY_MUSIC_DETAIL_EXTRAS,
  buildMusicAchievements,
  fetchMusicDetailExtras,
  pickAchievementBoxes,
  pickDanceMembers
} from "./music-detail-extras";

describe("music detail extras", () => {
  const boxes = pickAchievementBoxes([
    {
      id: 1,
      resourceBoxPurpose: "music_achievement",
      details: [
        { resourceBoxId: 1, seq: 2, resourceType: "coin", resourceQuantity: 500 },
        { resourceBoxId: 1, seq: 1, resourceType: "jewel", resourceQuantity: 10 }
      ]
    },
    { id: 2, resourceBoxPurpose: "music_achievement", details: [{ resourceType: "material" }] },
    { id: 1, resourceBoxPurpose: "mission_reward", details: [{ resourceType: "honor" }] }
  ]);

  it("keeps only music achievement boxes, items in seq order", () => {
    expect([...boxes.keys()]).toEqual([1, 2]);
    expect(boxes.get(1)?.map((detail) => detail.resourceType)).toEqual(["jewel", "coin"]);
  });

  it("splits score rank and per-difficulty combo rewards in classic's order", () => {
    const result = buildMusicAchievements(
      [
        {
          id: 4,
          musicAchievementType: "score_rank",
          musicAchievementTypeValue: "RANK_S",
          resourceBoxId: 2
        },
        {
          id: 1,
          musicAchievementType: "score_rank",
          musicAchievementTypeValue: "RANK_C",
          resourceBoxId: 1
        },
        {
          id: 9,
          musicAchievementType: "combo",
          musicAchievementTypeValue: "0.5",
          musicDifficultyType: "master",
          resourceBoxId: 2
        },
        {
          id: 8,
          musicAchievementType: "combo",
          musicAchievementTypeValue: "0.25",
          musicDifficultyType: "master",
          resourceBoxId: 1
        }
      ],
      boxes
    );
    expect(result.scoreRank.map((reward) => reward.value)).toEqual(["C", "S"]);
    expect(result.combo.master.map((reward) => reward.value)).toEqual(["0.25", "0.5"]);
    expect(result.combo.master[0].details).toHaveLength(2);
  });

  it("reads dance members in position order and skips empty slots", () => {
    const rows = [
      { musicId: 1, characterId1: 21, characterId3: 0, characterId2: 5, characterId4: 3 },
      { musicId: 2, characterId1: 1 }
    ];
    expect(pickDanceMembers(rows, 1)).toEqual([21, 5, 3]);
    expect(pickDanceMembers(rows, 3)).toEqual([]);
  });
});

describe("music achievement edge cases", () => {
  it("skips boxes without an id and reads boxes without details as empty", () => {
    const boxes = pickAchievementBoxes([
      null,
      { resourceBoxPurpose: "music_achievement" },
      { id: 3, resourceBoxPurpose: "music_achievement", details: "none" }
    ]);
    expect([...boxes.entries()]).toEqual([[3, []]]);
  });

  it("skips achievements without a value, a box, a known rank or a difficulty", () => {
    const result = buildMusicAchievements(
      [
        { id: 1, musicAchievementType: "score_rank", resourceBoxId: 1 },
        { id: 2, musicAchievementType: "score_rank", musicAchievementTypeValue: "RANK_A" },
        {
          id: 3,
          musicAchievementType: "score_rank",
          musicAchievementTypeValue: "RANK_SS",
          resourceBoxId: 1
        },
        { id: 4, musicAchievementType: "combo", musicAchievementTypeValue: "1", resourceBoxId: 1 },
        {
          id: 5,
          musicAchievementType: "full_combo",
          musicAchievementTypeValue: "1",
          resourceBoxId: 1
        },
        {
          musicAchievementType: "score_rank",
          musicAchievementTypeValue: "RANK_B",
          resourceBoxId: 9
        }
      ],
      new Map()
    );
    expect(result).toEqual({ scoreRank: [{ value: "B", details: [] }], combo: {} });
  });
});

describe("music detail extras loading", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockReset();
    sources.getEventsByRegionById.mockReset();
    sources.tables = {
      musicAchievements: [
        {
          id: 1,
          musicAchievementType: "score_rank",
          musicAchievementTypeValue: "RANK_C",
          resourceBoxId: 1
        }
      ],
      musicDanceMembers: [{ musicId: 7, characterId1: 21, characterId2: 1 }],
      musicDifficulties: [
        { musicId: 7, musicDifficulty: "master", releaseConditionId: 10 },
        { musicId: 7, musicDifficulty: "append", releaseConditionId: 11 },
        { musicId: 7, musicDifficulty: "expert", releaseConditionId: 99 },
        { musicId: 7, musicDifficulty: "hard" },
        { musicId: 8, musicDifficulty: "master", releaseConditionId: 10 }
      ],
      releaseConditions: [
        { id: 10, sentence: "Clear Expert", releaseConditionType: "none" },
        { id: 11, sentence: "Reach card level", releaseConditionType: "card_level" }
      ],
      eventMusics: [
        { musicId: 7, eventId: 30 },
        { musicId: 7, eventId: 20 },
        { musicId: 8, eventId: 1 }
      ]
    };
    sources.getEventsByRegionById.mockResolvedValue({ data: { name: "Event Twenty" } });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("answers the empty extras for a region without raw data or a bad id", async () => {
    expect(await fetchMusicDetailExtras("https://api.test", "cn", "7")).toBe(
      EMPTY_MUSIC_DETAIL_EXTRAS
    );
    expect(await fetchMusicDetailExtras("https://api.test", "jp", "seven")).toBe(
      EMPTY_MUSIC_DETAIL_EXTRAS
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("combines rewards, dance members, release conditions and the first event", async () => {
    fetchMock.mockResolvedValue(
      Response.json([
        {
          id: 1,
          resourceBoxPurpose: "music_achievement",
          details: [{ seq: 1, resourceType: "jewel", resourceQuantity: 10 }]
        }
      ])
    );
    const extras = await fetchMusicDetailExtras("https://api.test", "jp", "7");
    expect(extras).toEqual({
      scoreRank: [{ value: "C", details: [expect.objectContaining({ resourceType: "jewel" })] }],
      combo: {},
      danceMembers: [21, 1],
      difficultyReleaseConditions: { master: "Clear Expert", append: "Reach card level" },
      difficultyReleaseConditionKeys: { master: { contentKey: "release_cond:none_10" } },
      event: { id: 20, name: "Event Twenty" }
    });
    expect(fetchMock).toHaveBeenCalledWith(
      "https://raw.test/jp/resourceBoxes.json",
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
    expect(sources.getEventsByRegionById).toHaveBeenCalledWith({
      baseUrl: "https://api.test",
      path: { region: "jp", id: "20" }
    });
    // The achievement boxes are kept for an hour.
    await fetchMusicDetailExtras("https://api.test", "jp", "7");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("answers rewards without items while the resource box table cannot be read", async () => {
    fetchMock.mockResolvedValueOnce(new Response("", { status: 500 }));
    expect((await fetchMusicDetailExtras("https://api.test", "en", "7")).scoreRank).toEqual([
      { value: "C", details: [] }
    ]);
    fetchMock.mockResolvedValueOnce(Response.json({ not: "a list" }));
    expect((await fetchMusicDetailExtras("https://api.test", "tw", "7")).scoreRank).toEqual([
      { value: "C", details: [] }
    ]);
    fetchMock.mockRejectedValueOnce(new Error("offline"));
    expect((await fetchMusicDetailExtras("https://api.test", "kr", "7")).scoreRank).toEqual([
      { value: "C", details: [] }
    ]);
  });

  it("answers no release conditions, dance members or event for a song without rows", async () => {
    fetchMock.mockResolvedValue(Response.json([]));
    expect(await fetchMusicDetailExtras("https://api.test", "jp", "9")).toMatchObject({
      danceMembers: [],
      difficultyReleaseConditions: {},
      difficultyReleaseConditionKeys: {},
      event: null
    });
    expect(sources.getEventsByRegionById).not.toHaveBeenCalled();
  });

  it("names no event when the event lookup errors or throws", async () => {
    fetchMock.mockResolvedValue(Response.json([]));
    sources.getEventsByRegionById.mockResolvedValueOnce({ error: "not found" });
    expect((await fetchMusicDetailExtras("https://api.test", "jp", "7")).event).toEqual({
      id: 20,
      name: null
    });
    sources.getEventsByRegionById.mockRejectedValueOnce(new Error("offline"));
    expect((await fetchMusicDetailExtras("https://api.test", "jp", "7")).event).toEqual({
      id: 20,
      name: null
    });
  });

  it("degrades each part to empty when its table is missing or fails", async () => {
    fetchMock.mockResolvedValue(Response.json([]));
    sources.tables = {
      musicAchievements: new Error("offline"),
      musicDanceMembers: new Error("offline"),
      musicDifficulties: new Error("offline"),
      eventMusics: new Error("offline")
    };
    expect(await fetchMusicDetailExtras("https://api.test", "jp", "7")).toEqual({
      scoreRank: [],
      combo: {},
      danceMembers: [],
      difficultyReleaseConditions: {},
      difficultyReleaseConditionKeys: {},
      event: null
    });
    sources.tables = {
      musicDifficulties: [{ musicId: 7, musicDifficulty: "master", releaseConditionId: 10 }]
    };
    expect(await fetchMusicDetailExtras("https://api.test", "jp", "7")).toEqual({
      ...EMPTY_MUSIC_DETAIL_EXTRAS,
      difficultyReleaseConditionKeys: {}
    });
  });
});
