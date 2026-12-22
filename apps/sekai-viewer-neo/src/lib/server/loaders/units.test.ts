import { MasterApiError, type MasterApi, type Query } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import {
  UNIT_CARD_COUNT,
  UNIT_EVENT_COUNT,
  UNIT_LIVE_COUNT,
  UNIT_SONG_COUNT,
  loadUnit,
  toUnitMembers,
  toUnitProfile
} from "./units.js";

type Call = [string, Query | undefined];

const list = (items: unknown[], total = items.length) => ({
  items,
  pagination: { page: 1, total, has_next: total > items.length }
});

const song = (id: number) => ({ id, title: `Song ${id}`, publishedAt: id });
const event = (id: number) => ({ id, name: `Event ${id}`, startAt: id });
const card = (id: number) => ({
  id,
  prefix: `Card ${id}`,
  characterId: 5,
  cardRarity: { cardRarityType: "rarity_4" }
});
const live = (id: number) => ({ id, name: `Live ${id}`, virtualLiveType: "normal" });

/** A fake API for the idol unit: `answers` per path, a 503 for a path in `failing`. */
const fakeApi = (answers: Record<string, unknown>, failing: string[] = []) => {
  const calls: Call[] = [];
  const api: MasterApi = {
    get: (path, query) => {
      calls.push([path, query]);
      if (failing.includes(path)) return Promise.reject(new MasterApiError(path, 503, "down"));
      return Promise.resolve((answers[path] ?? list([])) as never);
    }
  };
  return { api, calls };
};

describe("toUnitProfile", () => {
  it("falls back to the profile name and needs a name", () => {
    expect(toUnitProfile({ unitProfileName: "MORE MORE JUMP!" }, "idol")).toEqual({
      unit: "idol",
      name: "MORE MORE JUMP!",
      sentence: null,
      color: null
    });
    expect(toUnitProfile({ unitName: "Vivid", unitProfileName: "Other" }, "street")?.name).toBe(
      "Vivid"
    );
    expect(toUnitProfile({ colorCode: "#fff" }, "idol")).toBeNull();
    expect(toUnitProfile("nope", "idol")).toBeNull();
  });
});

describe("toUnitMembers", () => {
  it("drops invalid IDs and falls back to the unit's own members without a roster", () => {
    expect(
      toUnitMembers(
        { items: [{ gameCharacterId: 0 }, { gameCharacterId: 1.5 }, { gameCharacterId: "x" }] },
        "idol"
      )
    ).toEqual([5, 6, 7, 8]);
    expect(toUnitMembers({ items: [] }, "piapro")).toEqual([21, 22, 23, 24, 25, 26]);
    // The roster lists the Virtual Singers who join the unit.
    expect(
      toUnitMembers({ items: [{ gameCharacterId: 21 }, { gameCharacterId: 5 }] }, "idol")
    ).toEqual([5, 21]);
  });
});

describe("loadUnit", () => {
  const answers = {
    "unitProfiles/jp/idol": {
      unitName: "MORE MORE JUMP!",
      profileSentence: "Idols",
      colorCode: "#88dd44"
    },
    "unitProfiles/jp/idol/members": { items: [{ gameCharacterId: 6 }, { gameCharacterId: 5 }] },
    "musics/jp/list": list(
      Array.from({ length: 8 }, (_, index) => song(index + 1)),
      40
    ),
    "events/jp/list": list(
      Array.from({ length: 6 }, (_, index) => event(index + 1)),
      12
    ),
    "cards/jp/list": list(
      Array.from({ length: 6 }, (_, index) => card(index + 1)),
      30
    ),
    "virtualLives/jp/list": list(
      Array.from({ length: 6 }, (_, index) => live(index + 1)),
      9
    ),
    "unitStories/jp/list": {
      items: [
        {
          unit: "idol",
          chapters: [
            {
              id: 1,
              unit: "idol",
              title: "Chapter 1",
              episodes: [{ episodeNo: 5 }, { episodeNo: 4 }]
            },
            { id: 2, unit: "idol", title: "Empty", episodes: [] }
          ]
        },
        { unit: "street", chapters: [{ id: 3, title: "Other", episodes: [{}] }] }
      ]
    }
  };

  it("assembles the profile, members and the newest of each kind with their totals", async () => {
    const { api, calls } = fakeApi(answers);
    const data = await loadUnit(api, "jp", "idol");

    expect(data.region).toBe("jp");
    expect(data.profile).toEqual({
      unit: "idol",
      name: "MORE MORE JUMP!",
      sentence: "Idols",
      color: "#88dd44"
    });
    expect(data.members).toEqual([5, 6]);
    expect(data.songs).toHaveLength(UNIT_SONG_COUNT);
    expect(data.songTotal).toBe(40);
    expect(data.events).toHaveLength(UNIT_EVENT_COUNT);
    expect(data.eventTotal).toBe(12);
    expect(data.cards).toHaveLength(UNIT_CARD_COUNT);
    expect(data.cardTotal).toBe(30);
    expect(data.lives).toHaveLength(UNIT_LIVE_COUNT);
    expect(data.liveTotal).toBe(9);
    expect(data.lives[0]).toMatchObject({ id: 1, name: "Live 1", virtualLiveType: "normal" });
    expect(data.chapters).toEqual([
      { id: 1, unit: "idol", title: "Chapter 1", episodes: 2, firstEpisode: 4 }
    ]);

    const query = (path: string) => calls.find(([asked]) => asked === path)?.[1];
    expect(query("musics/jp/list")).toMatchObject({ page_size: UNIT_SONG_COUNT, tag: "idol" });
    expect(query("events/jp/list")).toMatchObject({
      unit: "idol",
      page_size: UNIT_EVENT_COUNT,
      sort_by: "startAt",
      sort_order: "desc"
    });
    expect(query("cards/jp/list")).toMatchObject({ unit: "idol", page_size: UNIT_CARD_COUNT });
    expect(query("virtualLives/jp/list")).toEqual({
      page: 1,
      page_size: UNIT_LIVE_COUNT,
      character: "5,6,7,8",
      spoiler: true,
      sort_by: "startAt",
      sort_order: "desc"
    });
  });

  it("falls back to the unit's own data when the optional requests fail", async () => {
    const { api } = fakeApi({ "unitProfiles/jp/idol": { colorCode: "#fff" } }, [
      "unitProfiles/jp/idol/members",
      "musics/jp/list",
      "events/jp/list",
      "cards/jp/list",
      "virtualLives/jp/list",
      "unitStories/jp/list"
    ]);
    const data = await loadUnit(api, "jp", "idol");

    // A profile without a name is shown by the unit code.
    expect(data.profile).toEqual({ unit: "idol", name: "idol", sentence: null, color: null });
    expect(data.members).toEqual([5, 6, 7, 8]);
    expect(data).toMatchObject({
      songs: [],
      songTotal: 0,
      events: [],
      eventTotal: 0,
      cards: [],
      cardTotal: 0,
      lives: [],
      liveTotal: 0,
      chapters: []
    });
  });

  it("lets a failing profile request through", async () => {
    const { api } = fakeApi({}, ["unitProfiles/jp/idol"]);
    await expect(loadUnit(api, "jp", "idol")).rejects.toBeInstanceOf(MasterApiError);
  });
});
