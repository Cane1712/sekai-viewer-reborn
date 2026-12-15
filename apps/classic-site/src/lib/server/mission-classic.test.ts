import { beforeEach, describe, expect, it, vi } from "vitest";

const list = vi.hoisted(() => ({
  fetchCharacterMissions: vi.fn(),
  fetchMissionParameterGroupLevels: vi.fn(),
  fetchNormalMissions: vi.fn()
}));
vi.mock("#content/lib/server/mission-list.js", () => list);
const raw = vi.hoisted(() => ({ fetchHonorMissions: vi.fn(), fetchBeginnerMissions: vi.fn() }));
vi.mock("./mission-raw", () => raw);

import {
  parseMissionListQuery,
  toMissionListSearchParams,
  formatMissionSentence
} from "#classic/mission-query.js";
import type { HonorMissionItem } from "./mission-raw";
import {
  fetchBeginnerMissionItems,
  fetchCharacterMissionView,
  fetchHonorMissionPage,
  fetchNormalMissionItems,
  queryHonorMissions
} from "./mission-classic";

const mission = (id: number, seq: number, type: string): HonorMissionItem => ({
  id,
  seq,
  honorMissionType: type,
  requirement: 1,
  sentence: `Mission ${id}`,
  rewards: [],
  honor: null
});

describe("classic mission data", () => {
  beforeEach(() => vi.clearAllMocks());

  it("filters title missions by contained tag, sorts and pages them", () => {
    const items = [
      mission(1, 3, "clear_live"),
      mission(2, 2, "clear_live_combo"),
      mission(3, 1, "login"),
      mission(4, 4, "multi_live")
    ];
    const query = parseMissionListQuery(
      new URLSearchParams("type=clear_live&sort_by=seq&sort_order=desc"),
      "honorMissions"
    );
    const page = queryHonorMissions(items, query, 1, 1);
    expect(page.items.map((item) => item.id)).toEqual([1]);
    expect(page.pagination).toEqual({ page: 1, pageSize: 1, total: 2, hasNext: true });
    expect(queryHonorMissions(items, query, 2, 1).items.map((item) => item.id)).toEqual([2]);
  });

  it("writes the list query in the tag order", () => {
    const query = parseMissionListQuery(
      new URLSearchParams("type=read,make,nope"),
      "normalMissions"
    );
    expect(query.types).toEqual(["make", "read"]);
    expect(toMissionListSearchParams("normalMissions", query, 2).toString()).toBe(
      "family=normalMissions&type=make%2Cread&page=2"
    );
    expect(
      formatMissionSentence("Clear {requirement} lives", 1200, (value) =>
        value.toLocaleString("en")
      )
    ).toBe("Clear 1,200 lives");
  });

  it("loads every level of the chosen character mission in classic's type order", async () => {
    list.fetchCharacterMissions.mockResolvedValue([
      {
        characterMissionType: "waiting_room",
        sentence: "Wait",
        parameterGroup: { id: 2, levels: [], totalLevels: 1 }
      },
      {
        characterMissionType: "play_live",
        sentence: "Play {requirement}",
        parameterGroup: { id: 1, levels: [], totalLevels: 25 }
      }
    ]);
    list.fetchMissionParameterGroupLevels.mockImplementation(
      async (_base: string, _region: string, _group: number, page: number) => ({
        items:
          page === 1
            ? Array.from({ length: 20 }, (_, index) => ({
                seq: index + 1,
                requirement: (index + 1) * 10
              }))
            : Array.from({ length: 5 }, (_, index) => ({
                seq: index + 21,
                requirement: (index + 21) * 10
              }))
      })
    );
    const view = await fetchCharacterMissionView("https://api.test", "jp", 1, null);
    expect(view.types).toEqual(["play_live", "waiting_room"]);
    expect(view.type).toBe("play_live");
    expect(view.levels).toHaveLength(25);
    expect(list.fetchMissionParameterGroupLevels).toHaveBeenCalledTimes(2);

    const wait = await fetchCharacterMissionView("https://api.test", "jp", 1, "waiting_room");
    expect(wait.sentence).toBe("Wait");
  });
});

describe("classic mission lists", () => {
  beforeEach(() => vi.clearAllMocks());

  it("pages the title missions, or answers null when they cannot be read", async () => {
    const query = parseMissionListQuery(new URLSearchParams(), "honorMissions");
    raw.fetchHonorMissions.mockResolvedValueOnce([mission(1, 1, "login")]);
    expect(await fetchHonorMissionPage("https://api.test", "jp", query, 1)).toEqual({
      items: [mission(1, 1, "login")],
      pagination: expect.objectContaining({ page: 1, total: 1, hasNext: false })
    });
    expect(raw.fetchHonorMissions).toHaveBeenCalledWith("https://api.test", "jp");
    raw.fetchHonorMissions.mockResolvedValueOnce(null);
    expect(await fetchHonorMissionPage("https://api.test", "kr", query, 1)).toBeNull();
  });

  it("uses a normal mission's box items, else its own resource, else nothing", async () => {
    const boxItem = { resourceBoxId: 9, resourceType: "jewel", resourceQuantity: 50, seq: 1 };
    list.fetchNormalMissions.mockResolvedValue([
      {
        id: 1,
        seq: 1,
        normalMissionType: "play_live",
        sentence: null,
        requirement: 5,
        rewards: [
          { resourceBox: { details: [boxItem] } },
          {
            resourceBox: { details: [] },
            resourceBoxId: 3,
            resourceBoxPurpose: "mission_reward",
            resourceId: 7,
            resourceLevel: null,
            resourceQuantity: 2,
            resourceType: "material",
            seq: 2
          },
          { resourceBox: null, resourceType: null }
        ]
      }
    ]);
    expect(await fetchNormalMissionItems("https://api.test", "jp")).toEqual([
      {
        id: 1,
        seq: 1,
        missionType: "play_live",
        sentence: "",
        requirement: 5,
        rewards: [
          boxItem,
          {
            resourceBoxId: 3,
            resourceBoxPurpose: "mission_reward",
            resourceId: 7,
            resourceLevel: null,
            resourceQuantity: 2,
            resourceType: "material",
            seq: 2
          }
        ]
      }
    ]);
  });

  it("maps beginner missions to list items, or answers null without them", async () => {
    raw.fetchBeginnerMissions.mockResolvedValueOnce([
      {
        id: 3,
        seq: 2,
        beginnerMissionType: "read",
        beginnerMissionCategory: null,
        requirement: 1,
        sentence: "Read.",
        rewards: []
      }
    ]);
    expect(await fetchBeginnerMissionItems("https://api.test", "jp")).toEqual([
      { id: 3, seq: 2, missionType: "read", sentence: "Read.", requirement: 1, rewards: [] }
    ]);
    raw.fetchBeginnerMissions.mockResolvedValueOnce(null);
    expect(await fetchBeginnerMissionItems("https://api.test", "jp")).toBeNull();
  });
});

describe("character mission view fallbacks", () => {
  beforeEach(() => vi.clearAllMocks());

  it("answers an empty view for a character without missions", async () => {
    list.fetchCharacterMissions.mockResolvedValue([]);
    expect(await fetchCharacterMissionView("https://api.test", "jp", 3, "play_live")).toEqual({
      characterId: 3,
      types: [],
      type: null,
      sentence: null,
      levels: []
    });
    expect(list.fetchMissionParameterGroupLevels).not.toHaveBeenCalled();
  });

  it("reads one page of levels for a group id without a level count, dropping repeats", async () => {
    list.fetchCharacterMissions.mockResolvedValue([
      { characterMissionType: null },
      { characterMissionType: "play_live", parameterGroupId: 4 }
    ]);
    list.fetchMissionParameterGroupLevels.mockResolvedValue({
      items: [{ seq: 2 }, { seq: 1 }, { seq: 2 }, { seq: null }, { seq: null }]
    });
    const view = await fetchCharacterMissionView("https://api.test", "jp", 3, "unknown");
    expect(view.type).toBe("play_live");
    expect(view.sentence).toBeNull();
    expect(view.levels).toEqual([{ seq: null }, { seq: 1 }, { seq: 2 }]);
    expect(list.fetchMissionParameterGroupLevels).toHaveBeenCalledWith(
      "https://api.test",
      "jp",
      4,
      1
    );
  });

  it("keeps the embedded levels of a mission without a group", async () => {
    list.fetchCharacterMissions.mockResolvedValue([
      { characterMissionType: "play_live", parameterGroup: { levels: [{ seq: 1 }] } }
    ]);
    expect((await fetchCharacterMissionView("https://api.test", "jp", 3, null)).levels).toEqual([
      { seq: 1 }
    ]);
  });

  it("caps the level pages at thirty", async () => {
    list.fetchCharacterMissions.mockResolvedValue([
      {
        characterMissionType: "play_live",
        parameterGroup: { id: 1, levels: [], totalLevels: 10_000 }
      }
    ]);
    list.fetchMissionParameterGroupLevels.mockResolvedValue({ items: [] });
    await fetchCharacterMissionView("https://api.test", "jp", 3, null);
    expect(list.fetchMissionParameterGroupLevels).toHaveBeenCalledTimes(30);
  });
});
