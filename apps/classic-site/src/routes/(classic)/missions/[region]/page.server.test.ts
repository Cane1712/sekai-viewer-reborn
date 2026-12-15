import { beforeEach, describe, expect, it, vi } from "vitest";

const classic = vi.hoisted(() => ({
  fetchHonorMissionPage: vi.fn(),
  fetchNormalMissionItems: vi.fn(),
  fetchBeginnerMissionItems: vi.fn(),
  fetchCharacterMissionView: vi.fn()
}));
vi.mock("#classic/server/mission-classic.js", () => classic);
const { fetchStoryMissions, fetchMissionListPage } = vi.hoisted(() => ({
  fetchStoryMissions: vi.fn(),
  fetchMissionListPage: vi.fn()
}));
vi.mock("#content/lib/server/mission-list.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#content/lib/server/mission-list.js")>()),
  fetchStoryMissions,
  fetchMissionListPage
}));
const { fetchMissionCharacterOptions } = vi.hoisted(() => ({
  fetchMissionCharacterOptions: vi.fn()
}));
vi.mock("#content/lib/server/mission-characters.js", () => ({ fetchMissionCharacterOptions }));
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master-api.test"
}));

import { load } from "./+page.server";

type LoadResult = Record<string, unknown> & {
  family: string;
  page: number;
  listQuery: unknown;
  characterQuery: unknown;
};

const runLoad = async (search: string, region = "jp") =>
  (await load({
    params: { region },
    url: new URL(`http://localhost/classic/missions/${region}${search}`),
    route: { id: "/(classic)/missions/[region]" },
    locals: {}
  } as unknown as Parameters<typeof load>[0])) as unknown as LoadResult;

describe("mission page load", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    classic.fetchHonorMissionPage.mockResolvedValue({ items: [], pagination: {} });
    classic.fetchNormalMissionItems.mockResolvedValue([]);
    classic.fetchBeginnerMissionItems.mockResolvedValue([]);
    classic.fetchCharacterMissionView.mockResolvedValue(null);
    fetchStoryMissions.mockResolvedValue([]);
    fetchMissionCharacterOptions.mockResolvedValue([]);
  });

  it("shows the overview of every family for a bare mission URL, as Reborn does", async () => {
    fetchMissionListPage.mockResolvedValue({ items: [], pagination: { total: 0 } });
    const result = (await runLoad("?x=1", "tw")) as LoadResult & { overview: unknown[] };
    expect(result.family).toBe("all");
    expect(result.overview).toHaveLength(5);
  });

  it("sends an unknown family to the title missions and keeps the other parameters", async () => {
    await expect(runLoad("?family=liveMissions&x=1&page=2", "en")).rejects.toEqual(
      expect.objectContaining({
        status: 307,
        location: "/classic/missions/en?family=honorMissions&x=1&page=2"
      })
    );
  });

  it("loads one page of title missions for the type and sort", async () => {
    const result = await runLoad(
      "?family=honorMissions&type=login,clear_live,bogus&sort_order=desc&page=3"
    );
    expect(result.family).toBe("honorMissions");
    expect(result.page).toBe(3);
    expect(result.listQuery).toEqual({
      types: ["clear_live", "login"],
      sortBy: "id",
      sortOrder: "desc"
    });
    expect(classic.fetchHonorMissionPage).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      result.listQuery,
      3
    );
    expect(classic.fetchNormalMissionItems).not.toHaveBeenCalled();
  });

  it("loads the whole Normal and Beginner lists", async () => {
    const normal = await runLoad("?family=normalMissions&type=make");
    await expect(normal.rewardMissions).resolves.toEqual([]);
    expect(normal.listQuery).toMatchObject({ types: ["make"] });
    const beginner = await runLoad("?family=beginnerMissions");
    await expect(beginner.rewardMissions).resolves.toEqual([]);
    expect(classic.fetchBeginnerMissionItems).toHaveBeenCalledWith("https://master-api.test", "jp");
  });

  it("opens Character Missions on the first character and play_live by default", async () => {
    const result = await runLoad("?family=characterMissionV2s");
    expect(result.characterQuery).toEqual({ character: null, type: null });
    expect(classic.fetchCharacterMissionView).toHaveBeenCalledWith(
      "https://master-api.test",
      "jp",
      1,
      null
    );
    await runLoad("?family=characterMissionV2s&character=5&type=waiting_room");
    expect(classic.fetchCharacterMissionView).toHaveBeenLastCalledWith(
      "https://master-api.test",
      "jp",
      5,
      "waiting_room"
    );
  });

  it("streams null when a list fails", async () => {
    classic.fetchHonorMissionPage.mockRejectedValue(new Error("down"));
    await expect((await runLoad("?family=honorMissions")).honorMissions).resolves.toBeNull();
    fetchStoryMissions.mockRejectedValue(new Error("down"));
    await expect((await runLoad("?family=storyMissions")).storyMissions).resolves.toEqual({
      items: [],
      loadFailed: true
    });
  });

  it("previews every family for Reborn's All overview, one failure at a time", async () => {
    const row = (id: number) => ({ id, sentence: `Mission ${id}`, requirement: id, rewards: [] });
    classic.fetchHonorMissionPage.mockResolvedValue({
      items: [1, 2, 3, 4, 5].map(row),
      pagination: { total: 40 }
    });
    classic.fetchNormalMissionItems.mockResolvedValue([row(11), row(12)]);
    classic.fetchBeginnerMissionItems.mockRejectedValue(new Error("down"));
    fetchMissionListPage.mockImplementation(async (_base, _region, [family]) => ({
      items:
        family === "storyMissions"
          ? [
              {
                id: 21,
                sentence: null,
                requirement: 3,
                rewards: [{ resourceType: "jewel", resourceQuantity: 50, seq: 1 }]
              }
            ]
          : [],
      pagination: { total: family === "storyMissions" ? 7 : 120 }
    }));
    const result = (await runLoad("?family=all")) as LoadResult & {
      overview: { family: string; summary: Promise<unknown> }[];
    };
    expect(result.family).toBe("all");
    expect(result.overview.map((entry) => entry.family)).toEqual([
      "honorMissions",
      "characterMissionV2s",
      "normalMissions",
      "beginnerMissions",
      "storyMissions"
    ]);
    const summaries = (await Promise.all(result.overview.map((entry) => entry.summary))) as {
      family: string;
      total: number | null;
      items: { id: number; sentence: string | null; rewards: unknown[] }[];
      loadFailed: boolean;
    }[];
    const [honor, character, normal, beginner, story] = summaries;
    // The preview stops at four missions; the count is the family's own.
    expect(honor.total).toBe(40);
    expect(honor.items.map((item) => item.id)).toEqual([1, 2, 3, 4]);
    expect(honor.loadFailed).toBe(false);
    expect(character).toEqual({
      family: "characterMissionV2s",
      total: 120,
      items: [],
      loadFailed: false
    });
    expect(normal.total).toBe(2);
    expect(normal.items.map((item) => item.sentence)).toEqual(["Mission 11", "Mission 12"]);
    // A failing family reports itself and holds back no other.
    expect(beginner).toEqual({
      family: "beginnerMissions",
      total: null,
      items: [],
      loadFailed: true
    });
    expect(story.total).toBe(7);
    expect(story.items).toEqual([
      {
        id: 21,
        sentence: null,
        requirement: 3,
        rewards: [expect.objectContaining({ resourceType: "jewel", resourceQuantity: 50, seq: 1 })]
      }
    ]);
  });
});
