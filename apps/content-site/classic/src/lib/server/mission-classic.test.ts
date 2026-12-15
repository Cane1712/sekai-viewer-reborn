import { beforeEach, describe, expect, it, vi } from "vitest";

const list = vi.hoisted(() => ({
  fetchCharacterMissions: vi.fn(),
  fetchMissionParameterGroupLevels: vi.fn(),
  fetchNormalMissions: vi.fn()
}));
vi.mock("#lib/server/mission-list.js", () => list);
vi.mock("./mission-raw", () => ({ fetchHonorMissions: vi.fn(), fetchBeginnerMissions: vi.fn() }));

import {
  parseMissionListQuery,
  toMissionListSearchParams,
  formatMissionSentence
} from "#classic/mission-query.js";
import type { HonorMissionItem } from "./mission-raw";
import { fetchCharacterMissionView, queryHonorMissions } from "./mission-classic";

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
