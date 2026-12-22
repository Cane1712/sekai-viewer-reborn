import type { MasterApi, Query } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import type { LibraryCategory, LibraryQuery } from "#lib/views/library/library-query.js";
import { fetchAllPages, toEventRow } from "./events-list.js";
import {
  LIBRARY_PAGE_SIZE,
  fetchAllSongs,
  fetchLibraryPage,
  fetchSongPage,
  songsSungBy,
  toCardRow,
  toGachaRow,
  toLiveRow,
  toSongRow
} from "./library.js";

type Call = [string, Query | undefined];

/** A fake API answering every request with `body` (one item by default) and recording calls. */
const fakeApi = (body: Record<string, unknown> | ((query?: Query) => Record<string, unknown>)) => {
  const calls: Call[] = [];
  const api: MasterApi = {
    get: (path, query) => {
      calls.push([path, query]);
      return Promise.resolve((typeof body === "function" ? body(query) : body) as never);
    }
  };
  return { api, calls };
};

const libraryQuery = (cat: LibraryCategory, extra: Partial<LibraryQuery> = {}): LibraryQuery => ({
  cat,
  sort: null,
  page: 1,
  characters: [],
  attr: null,
  rarity: null,
  unit: null,
  type: null,
  ongoing: false,
  q: "",
  ...extra
});

describe("library rows", () => {
  it("reads a song with its levels and singers", () => {
    const song = toSongRow({
      id: 797,
      title: "ラプラスショコラ",
      assetbundleName: "jacket_s_797",
      tags: ["all", "idol"],
      composer: "Kai",
      publishedAt: 1796104800000,
      availableRegions: ["jp"],
      difficulties: [
        { musicDifficulty: "expert", playLevel: 25 },
        { musicDifficulty: "master", playLevel: 30, isPlus: true }
      ],
      vocalCharacterIds: ["5", "6", "21", "21"]
    });
    expect(song).toMatchObject({
      id: 797,
      unit: "idol",
      masterLevel: 30,
      appendLevel: null,
      levels: [
        { difficulty: "expert", level: 25, plus: false },
        { difficulty: "master", level: 30, plus: true }
      ],
      vocalCharacterIds: [5, 6, 21]
    });
    expect(songsSungBy(song ? [song] : [], [21])).toHaveLength(1);
    expect(songsSungBy(song ? [song] : [], [20])).toHaveLength(0);
  });

  it("reads events, gacha and virtual lives", () => {
    expect(
      toEventRow({
        id: 228,
        name: "Spark the Pulse",
        eventType: "marathon",
        unit: "street",
        bannerGameCharacterId: 12,
        startAt: 1,
        aggregateAt: 2
      })
    ).toMatchObject({ id: 228, bannerCharacterId: 12, unit: "street" });
    expect(toGachaRow({ id: 1, name: "G", gachaType: "ceil", endAt: 5 })).toMatchObject({
      gachaType: "ceil",
      endAt: 5
    });
    expect(toLiveRow({ id: 2, virtualLiveType: "streaming" })).toMatchObject({
      name: "",
      virtualLiveType: "streaming"
    });
    expect(toEventRow({ name: "no id" })).toBeNull();
  });

  it("fetches every page of a list", async () => {
    const pages: number[] = [];
    const all = await fetchAllPages(async (page) => {
      pages.push(page);
      return { items: [page * 10, page * 10 + 1], total: 5, hasNext: page < 3, page };
    });
    expect(pages.sort()).toEqual([1, 2, 3]);
    expect(all).toEqual([10, 11, 20, 21, 30, 31]);
  });
});

describe("toSongRow and toCardRow", () => {
  it("rejects a record that is not a song or a card", () => {
    expect(toSongRow({ title: "no id" })).toBeNull();
    expect(toCardRow({ prefix: "no id" })).toBeNull();
  });

  it("reads a card as the library lists it", () => {
    expect(
      toCardRow({
        id: 9,
        prefix: "Wonderland",
        characterId: 21,
        attr: "cute",
        cardRarity: { cardRarityType: "rarity_4" }
      })
    ).toMatchObject({ id: 9, prefix: "Wonderland", rarity: "rarity_4", characterId: 21 });
  });
});

describe("fetchSongPage", () => {
  const body = { items: [{ id: 1, title: "A" }], pagination: { total: 1, has_next: false } };

  it("filters by the unit's tag, or by the tags of several units", async () => {
    const { api, calls } = fakeApi(body);
    await fetchSongPage(api, "jp", { unit: "idol" });
    await fetchSongPage(api, "jp", { units: ["idol", "street"] });
    await fetchSongPage(api, "jp", { units: [] });
    await fetchSongPage(api, "jp", {
      unit: null,
      units: ["street"],
      sortBy: "id",
      sortOrder: "asc"
    });

    const tags = calls.map(([, query]) => query?.tag);
    expect(tags[0]).toBe("idol");
    expect(tags[1]).toBe("idol,street");
    expect(tags[2]).toBeUndefined();
    expect(tags[3]).toBe("street");
    expect(calls[0]?.[1]).toMatchObject({
      page: 1,
      page_size: 50,
      sort_by: "publishedAt",
      sort_order: "desc"
    });
    expect(calls[3]?.[1]).toMatchObject({ sort_by: "id", sort_order: "asc" });
  });

  it("searches in every language when a name is given", async () => {
    const { api, calls } = fakeApi({ musics: body });
    const page = await fetchSongPage(api, "en", { name: "tell your world" });

    expect(calls[0]?.[0]).toBe("search/en");
    expect(calls[0]?.[1]).toMatchObject({ q: "tell your world", type: "musics" });
    expect(page.items.map((item) => item.id)).toEqual([1]);
  });
});

describe("fetchAllSongs", () => {
  it("reads every page of a hundred songs", async () => {
    const { api, calls } = fakeApi((query) => {
      const page = Number(query?.page);
      return {
        items: [
          { id: page * 2 - 1, title: "a" },
          { id: page * 2, title: "b" }
        ],
        pagination: { page, total: 4, has_next: page === 1 }
      };
    });
    const songs = await fetchAllSongs(api, "kr");
    expect(songs.map((song) => song.id)).toEqual([1, 2, 3, 4]);
    expect(calls.map(([path, query]) => [path, query?.page, query?.page_size])).toEqual([
      ["musics/kr/list", 1, 100],
      ["musics/kr/list", 2, 100]
    ]);
  });
});

describe("fetchLibraryPage", () => {
  const item = { id: 3, name: "Thing", prefix: "Thing", title: "Thing" };
  const answer = { items: [item], pagination: { page: 2, total: 41, has_next: true } };

  it("reads the cards with the filters of the query", async () => {
    const { api, calls } = fakeApi(answer);
    const page = await fetchLibraryPage(
      api,
      "jp",
      libraryQuery("cards", {
        page: 2,
        characters: [21, 5],
        attr: "cute",
        rarity: "rarity_4",
        unit: "piapro",
        sort: { key: "id", order: "asc", labelKey: "x" }
      })
    );

    expect(page).toMatchObject({ cat: "cards", total: 41, hasNext: true, page: 2 });
    expect(calls).toEqual([
      [
        "cards/jp/list",
        {
          page: 2,
          page_size: 20,
          character: "21,5",
          attr: "cute",
          rarity: "rarity_4",
          unit: "piapro",
          name: undefined,
          spoiler: undefined,
          sort_by: "id",
          sort_order: "asc"
        }
      ]
    ]);
  });

  it("uses the release date, newest first, for cards without a sort", async () => {
    const { api, calls } = fakeApi(answer);
    await fetchLibraryPage(api, "jp", libraryQuery("cards"));
    expect(calls[0]?.[1]).toMatchObject({
      character: undefined,
      attr: undefined,
      sort_by: "releaseAt",
      sort_order: "desc"
    });
  });

  it("applies what the search text means to the card filters", async () => {
    const { api, calls } = fakeApi(answer);
    await fetchLibraryPage(api, "jp", libraryQuery("cards", { q: "miku cute" }));
    // "miku" and "cute" become filters, so nothing is left to search by name.
    expect(calls).toHaveLength(1);
    expect(calls[0]?.[0]).toBe("cards/jp/list");
    expect(calls[0]?.[1]).toMatchObject({ character: "21", attr: "cute" });
    expect(calls[0]?.[1]).not.toHaveProperty("name");
  });

  it("reads the songs, events and live lists with the page size of the library", async () => {
    const { api, calls } = fakeApi(answer);
    const sort = { key: "publishedAt", order: "asc", labelKey: "x" } as const;
    const songs = await fetchLibraryPage(
      api,
      "tw",
      libraryQuery("songs", { unit: "idol", sort, page: 3 })
    );
    expect(songs).toMatchObject({ cat: "songs", total: 41 });
    expect(calls[0]).toEqual([
      "musics/tw/list",
      expect.objectContaining({
        page: 3,
        page_size: LIBRARY_PAGE_SIZE,
        tag: "idol",
        sort_by: "publishedAt",
        sort_order: "asc"
      })
    ]);

    const events = await fetchLibraryPage(
      api,
      "tw",
      libraryQuery("events", { unit: "idol", type: "marathon", attr: "cute" })
    );
    expect(events.cat).toBe("events");
    expect(calls[1]).toEqual([
      "events/tw/list",
      expect.objectContaining({
        page_size: LIBRARY_PAGE_SIZE,
        unit: "idol",
        event_type: "marathon",
        attr: "cute"
      })
    ]);

    await fetchLibraryPage(api, "tw", libraryQuery("events"));
    expect(calls[2]?.[1]).toMatchObject({
      unit: undefined,
      event_type: undefined,
      attr: undefined
    });
  });

  it("reads gachas and virtual lives", async () => {
    const { api, calls } = fakeApi(answer);
    const gacha = await fetchLibraryPage(api, "jp", libraryQuery("gacha", { ongoing: true }));
    expect(gacha).toMatchObject({ cat: "gacha", total: 41, page: 2 });
    expect(calls[0]).toEqual([
      "gachas/jp/list",
      { page: 1, page_size: 20, ongoing: true, sort_by: "startAt", sort_order: "desc" }
    ]);
    await fetchLibraryPage(api, "jp", libraryQuery("gacha"));
    expect(calls[1]?.[1]).toMatchObject({ ongoing: undefined });

    const lives = await fetchLibraryPage(
      api,
      "jp",
      libraryQuery("live", { q: "wonder", type: "normal" })
    );
    expect(lives.cat).toBe("live");
    expect(calls[2]).toEqual([
      "virtualLives/jp/list",
      {
        page: 1,
        page_size: 20,
        name: "wonder",
        virtual_live_type: "normal",
        sort_by: "startAt",
        sort_order: "desc"
      }
    ]);
  });

  it("reads the collections with the first selected character", async () => {
    const { api, calls } = fakeApi(answer);
    const costumes = await fetchLibraryPage(
      api,
      "jp",
      libraryQuery("costumes", { characters: [4, 5] })
    );
    const honors = await fetchLibraryPage(api, "jp", libraryQuery("honors"));
    const stamps = await fetchLibraryPage(api, "jp", libraryQuery("stamps", { characters: [7] }));
    const comics = await fetchLibraryPage(api, "jp", libraryQuery("comics", { page: 2 }));

    expect([costumes.cat, honors.cat, stamps.cat, comics.cat]).toEqual([
      "costumes",
      "honors",
      "stamps",
      "comics"
    ]);
    expect(calls.map(([path]) => path)).toEqual([
      "costume3dOutfits/jp/list",
      "honors/jp/list",
      "stamps/jp/list",
      "comics/jp/list"
    ]);
    expect(calls[0]?.[1]).toMatchObject({ character_id: 4, page_size: 20 });
    expect(calls[2]?.[1]).toMatchObject({ character_id: 7 });
    expect(calls[3]?.[1]).toMatchObject({ page: 2, page_size: 20 });
  });
});
