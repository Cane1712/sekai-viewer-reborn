import { MasterApiError, type MasterApi, type Query } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import { fetchVirtualLivePage, loadVirtualLive } from "./virtual-lives.js";

const NOW = 5_000;

const live = (id: number, startAt: number, endAt: number, extra: Record<string, unknown> = {}) => ({
  id,
  name: `Live ${id}`,
  virtualLiveType: "normal",
  assetbundleName: `vl_${id}`,
  startAt,
  endAt,
  ...extra
});

/** A fake API answering every request with `body` and recording the path and query. */
const listApi = (body: Record<string, unknown>) => {
  const calls: [string, Query | undefined][] = [];
  const api: MasterApi = {
    get: (path, query) => {
      calls.push([path, query]);
      return Promise.resolve(body);
    }
  };
  return { api, calls };
};

const lives = [
  live(1, 1_000, 2_000), // ended
  live(2, 4_000, 9_000), // ongoing
  live(3, 8_000, 9_000), // upcoming, later
  live(4, 6_000, 7_000), // upcoming, sooner
  { name: "no id" }
];

describe("fetchVirtualLivePage", () => {
  it("reads one page with its status and pagination", async () => {
    const { api, calls } = listApi({
      items: lives,
      pagination: { total: 40, has_next: true, page: 2 }
    });
    const page = await fetchVirtualLivePage(api, "jp", { page: 2, types: ["a", "b"] }, NOW);

    expect(calls).toEqual([
      [
        "virtualLives/jp/list",
        {
          page: 2,
          page_size: 30,
          virtual_live_type: "a,b",
          sort_by: "startAt",
          sort_order: "desc"
        }
      ]
    ]);
    expect(page.items.map((item) => [item.id, item.status])).toEqual([
      [1, "ended"],
      [2, "ongoing"],
      [3, "upcoming"],
      [4, "upcoming"]
    ]);
    expect(page).toMatchObject({ total: 40, hasNext: true, page: 2 });
    expect(page.items[1]).toMatchObject({
      name: "Live 2",
      type: "normal",
      assetBundleName: "vl_2"
    });
  });

  it("filters an ended page and falls back to the item count without pagination", async () => {
    const { api, calls } = listApi({ items: lives });
    const page = await fetchVirtualLivePage(api, "en", { status: "ended", pageSize: 5 }, NOW);

    expect(page.items.map((item) => item.id)).toEqual([1]);
    expect(page).toEqual({ items: page.items, total: 1, hasNext: false, page: 1 });
    expect(calls[0]?.[1]).toMatchObject({ page: 1, page_size: 5, virtual_live_type: undefined });
  });

  it("lists the ongoing lives on one page of the newest hundred", async () => {
    const { api, calls } = listApi({ items: lives });
    const page = await fetchVirtualLivePage(api, "jp", { status: "ongoing" }, NOW);

    expect(calls[0]?.[1]).toEqual({
      page: 1,
      page_size: 100,
      spoiler: undefined,
      virtual_live_type: undefined,
      sort_by: "startAt",
      sort_order: "desc"
    });
    expect(page).toMatchObject({ total: 1, hasNext: false, page: 1 });
    expect(page.items.map((item) => item.id)).toEqual([2]);
  });

  it("lists the upcoming lives soonest first, with spoilers", async () => {
    const { api, calls } = listApi({ items: lives });
    const page = await fetchVirtualLivePage(api, "jp", { status: "upcoming", types: [] }, NOW);

    expect(calls[0]?.[1]).toMatchObject({ spoiler: true, virtual_live_type: undefined });
    expect(page.items.map((item) => item.id)).toEqual([4, 3]);
    expect(page.total).toBe(2);
  });

  it("treats a live without times as ongoing and sorts a missing start first", async () => {
    const { api } = listApi({
      items: [live(5, 6_500, 9_000), { id: 6, name: "Open", virtualLiveType: "normal" }]
    });
    const upcoming = await fetchVirtualLivePage(api, "jp", { status: "upcoming" }, NOW);
    expect(upcoming.items.map((item) => item.id)).toEqual([5]);
    const ongoing = await fetchVirtualLivePage(api, "jp", { status: "ongoing" }, NOW);
    expect(ongoing.items.map((item) => item.id)).toEqual([6]);
  });
});

const character = (seq: number, unitId: number) => ({ seq, gameCharacterUnitId: unitId });

const detail = {
  ...live(10, 1_000, 2_000),
  virtualLiveCharacters: [character(2, 32), character(1, 21), character(3, 100), character(4, 21)],
  virtualLiveRewards: [],
  screenMvMusicVocal: { musicId: 7 },
  virtualLiveBeginnerSchedules: [
    { dayOfWeek: "monday", startTime: "20:00:00", endTime: "21:30:00" }
  ]
};

const setlistItems = [
  { id: 3, seq: 3, virtualLiveSetlistType: "mc", assetbundleName: "mc_a" },
  { id: 1, seq: 1, virtualLiveSetlistType: "music", musicId: 5, musicVocalId: 50 },
  { id: 2, seq: 2, virtualLiveSetlistType: "music", musicId: 5, musicVocalId: 51 },
  { id: 4, seq: 4, virtualLiveSetlistType: "music", musicId: 6, musicVocalId: 60 },
  { id: 5, seq: 5, virtualLiveSetlistType: "mc_timeline", assetbundleName: "mc_b" },
  { id: 6, seq: 6, virtualLiveSetlistType: "music", musicId: 7, musicVocalId: 70 }
];

const musicDetail = (id: number, vocalId: number) => ({
  music: { id, title: `Song ${id}`, assetbundleName: `jacket_${id}` },
  vocals: [
    {
      id: vocalId,
      characters: [
        { characterType: "game_character", characterId: 21 },
        { characterType: "outside_character", characterId: 3 },
        { characterType: "game_character" }
      ]
    },
    { id: 999, characters: [{ characterType: "game_character", characterId: 1 }] }
  ]
});

const liveApi = (overrides: Record<string, () => unknown> = {}) => {
  const paths: string[] = [];
  const api: MasterApi = {
    get: (path) => {
      paths.push(path);
      const override = overrides[path];
      if (override) return Promise.resolve().then(override) as ReturnType<MasterApi["get"]>;
      if (path === "virtualLives/jp/10") return Promise.resolve(detail);
      if (path === "virtualLives/jp/10/schedules") {
        return Promise.resolve({
          items: [
            { startAt: 3_000, endAt: 4_000 },
            { startAt: 1_000, endAt: 2_000 },
            { startAt: 5_000 }
          ]
        });
      }
      if (path === "virtualLives/jp/10/setlists") return Promise.resolve({ items: setlistItems });
      if (path === "virtualLives/jp/10/items") {
        return Promise.resolve({
          items: [
            {
              id: 2,
              name: "Big",
              costVirtualCoin: 50,
              costJewel: 5,
              virtualItemCategory: "spread"
            },
            { id: 1, name: "Small", costVirtualCoin: 10 },
            { id: 3, name: "Owned", virtualItemType: "user_owned" }
          ]
        });
      }
      const song = /^musics\/jp\/(\d+)\/detail$/.exec(path);
      if (song) {
        const id = Number(song[1]);
        // Song 6 cannot be read; the others answer with their vocal.
        if (id === 6) return Promise.reject(new MasterApiError(path, 404, "Not found"));
        return Promise.resolve(musicDetail(id, id * 10));
      }
      return Promise.reject(new MasterApiError(path, 404, "Not found"));
    }
  };
  return { api, paths };
};

describe("loadVirtualLive", () => {
  it("assembles the live, its shows, setlist, cheer items and screen song", async () => {
    const { api, paths } = liveApi();
    const data = await loadVirtualLive(api, "jp", 10);

    expect(data.region).toBe("jp");
    expect(data.timeZone).toBe("Asia/Tokyo");
    expect(data.live).toMatchObject({
      id: 10,
      name: "Live 10",
      assetBundleName: "vl_10",
      characterIds: [21, 22]
    });
    expect(data.shows).toEqual([
      { startAt: 1_000, endAt: 2_000 },
      { startAt: 3_000, endAt: 4_000 }
    ]);
    expect(data.weeklyShows).toEqual([{ dayOfWeek: 1, start: 1_200, end: 1_290 }]);
    expect(data.cheerItems.map((item) => [item.id, item.venueWide])).toEqual([
      [1, false],
      [2, true]
    ]);
    // Each song is read once, even when sung in two versions.
    expect(paths.filter((path) => path.startsWith("musics/"))).toEqual([
      "musics/jp/5/detail",
      "musics/jp/6/detail",
      "musics/jp/7/detail"
    ]);
    expect(data.setlist.map((entry) => [entry.id, entry.kind, entry.song?.id ?? null])).toEqual([
      [1, "song", 5],
      [2, "song", 5],
      [3, "mc", null],
      [4, "song", null],
      [5, "mc", null],
      [6, "song", 7]
    ]);
    // The song's singers come from the first version in the setlist; non-game characters are left out.
    expect(data.setlist[0]?.song).toEqual({
      id: 5,
      title: "Song 5",
      assetBundleName: "jacket_5",
      characterIds: [21]
    });
    expect(data.setlist.map((entry) => entry.mcPart)).toEqual([null, null, 1, null, 2, null]);
    expect(data.screenSong).toMatchObject({ id: 7, title: "Song 7" });
  });

  it("reads the screen song on its own and survives failing side requests", async () => {
    const { api, paths } = liveApi({
      "virtualLives/jp/10/schedules": () => {
        throw new MasterApiError("schedules", 500, "boom");
      },
      "virtualLives/jp/10/setlists": () => {
        throw new MasterApiError("setlists", 500, "boom");
      },
      "virtualLives/jp/10/items": () => {
        throw new MasterApiError("items", 500, "boom");
      }
    });
    const data = await loadVirtualLive(api, "jp", 10);

    expect(data.shows).toEqual([]);
    expect(data.setlist).toEqual([]);
    expect(data.cheerItems).toEqual([]);
    expect(paths.filter((path) => path.startsWith("musics/"))).toEqual(["musics/jp/7/detail"]);
    // The screen song has no vocal version to pick, so it has no singers.
    expect(data.screenSong).toEqual({
      id: 7,
      title: "Song 7",
      assetBundleName: "jacket_7",
      characterIds: []
    });
  });

  it("has no screen song when the live names none or the song is unknown", async () => {
    const { api } = liveApi({
      "virtualLives/jp/10": () => ({ ...detail, screenMvMusicVocal: null })
    });
    expect((await loadVirtualLive(api, "jp", 10)).screenSong).toBeNull();

    const missing = liveApi({
      "musics/jp/7/detail": () => {
        throw new MasterApiError("musics", 404, "Not found");
      }
    });
    expect((await loadVirtualLive(missing.api, "jp", 10)).screenSong).toBeNull();
  });

  it("answers 404 for a body that is not a virtual live", async () => {
    const { api } = liveApi({ "virtualLives/jp/10": () => ({ name: "no id" }) });
    await expect(loadVirtualLive(api, "jp", 10)).rejects.toMatchObject({ status: 404 });
  });

  it("ignores a song detail without a music record", async () => {
    const { api } = liveApi({ "musics/jp/7/detail": () => ({ vocals: [] }) });
    const data = await loadVirtualLive(api, "jp", 10);
    expect(data.screenSong).toBeNull();
  });
});
