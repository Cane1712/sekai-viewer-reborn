import type { MasterApi, Query } from "@platform/sekai-domain";
import { describe, expect, it } from "vitest";
import {
  MYSEKAI_PAGE_SIZE,
  fetchMysekaiFixtureFilters,
  fetchMysekaiFixturePage,
  fetchMysekaiFramePage,
  fetchMysekaiMaterialPage,
  fetchMysekaiShopPage,
  fetchMysekaiSoundtrackCategories,
  fetchMysekaiSoundtrackPage,
  loadMysekaiFixture,
  loadMysekaiMaterial
} from "./mysekai.js";

type Call = [string, Query | undefined];

/** A fake API answering each path from `answers` (an empty list otherwise), recording calls. */
const fakeApi = (answers: Record<string, unknown | ((query?: Query) => unknown)> = {}) => {
  const calls: Call[] = [];
  const api: MasterApi = {
    get: (path, query) => {
      calls.push([path, query]);
      const answer = answers[path];
      const body = typeof answer === "function" ? answer(query) : answer;
      return Promise.resolve(
        (body ?? { items: [], pagination: { page: 1, total: 0, has_next: false } }) as never
      );
    }
  };
  return { api, calls };
};

const page = (items: unknown[], extra: Record<string, unknown> = {}) => ({
  items,
  pagination: { page: 1, total: items.length, has_next: false, ...extra }
});

const material = (id: number, name: string, type: string, seq?: number) => ({
  id,
  name,
  mysekaiMaterialType: type,
  seq
});

describe("materials", () => {
  const materials = [
    material(3, "Iron ore", "mineral", 2),
    material(1, "Oak wood", "wood", 1),
    material(2, "Sunflower", "plant", 3),
    material(4, "Junk part", "junk", 4),
    material(5, "Mineral dust", "mineral")
  ];

  it("lists one tab's materials matching the text, in the game's order", async () => {
    const { api, calls } = fakeApi({ "mysekaiMaterials/jp/list": page(materials) });
    const result = await fetchMysekaiMaterialPage(api, "jp", {
      cat: "materials",
      q: " IRON ",
      tab: "mineral"
    });

    expect(calls).toEqual([["mysekaiMaterials/jp/list", { page: 1, page_size: 100 }]]);
    expect(result.items.map((item) => item.id)).toEqual([3]);
    expect(result).toMatchObject({ total: 1, hasNext: false, page: 1 });
  });

  it("lists every tab without a tab or text, and groups the unknown types under other", async () => {
    const { api } = fakeApi({ "mysekaiMaterials/en/list": page(materials) });
    const all = await fetchMysekaiMaterialPage(api, "en", { cat: "materials", q: "", tab: null });
    expect(all.items.map((item) => item.id)).toEqual([1, 3, 2, 4, 5]);

    const other = await fetchMysekaiMaterialPage(api, "en", {
      cat: "materials",
      q: "",
      tab: "other"
    });
    expect(other.items.map((item) => item.id)).toEqual([4]);
  });

  it("reads every page of a long list", async () => {
    const { api, calls } = fakeApi({
      "mysekaiMaterials/jp/list": (query?: Query) =>
        query?.page === 1
          ? page([material(1, "A", "wood"), material(2, "B", "wood")], {
              total: 4,
              has_next: true
            })
          : page([material(3, "C", "wood"), material(4, "D", "wood")], { page: 2, total: 4 })
    });
    const result = await fetchMysekaiMaterialPage(api, "jp", {
      cat: "materials",
      q: "",
      tab: null
    });
    expect(result.items.map((item) => item.id)).toEqual([1, 2, 3, 4]);
    expect(calls.map(([, query]) => query?.page)).toEqual([1, 2]);
  });

  it("loads a material with the fixtures it builds, or answers 404", async () => {
    const { api, calls } = fakeApi({
      "mysekaiMaterials/tw/7": {
        ...material(7, "Gold", "mineral"),
        usedBy: [
          { fixture: { id: 90, name: "Lamp" }, quantity: 3 },
          { fixture: { name: "no id" }, quantity: 1 },
          { fixture: { id: 91, name: "Desk" } }
        ]
      },
      "mysekaiMaterials/tw/8": { name: "no id" }
    });
    const data = await loadMysekaiMaterial(api, "tw", 7);

    expect(calls[0]?.[0]).toBe("mysekaiMaterials/tw/7");
    expect(data.region).toBe("tw");
    expect(data.material.name).toBe("Gold");
    expect(data.material.usedBy.map((use) => [use.fixture.id, use.quantity])).toEqual([
      [90, 3],
      [91, 0]
    ]);
    await expect(loadMysekaiMaterial(api, "tw", 8)).rejects.toMatchObject({ status: 404 });
  });
});

describe("fixtures", () => {
  it("passes the filters as API parameters, with the sub-genre only under a genre", async () => {
    const { api, calls } = fakeApi({
      "mysekaiFixtures/jp/list": page(
        [{ id: 5, name: "Chair", mysekaiFixtureMainGenreId: 2 }, {}],
        {
          total: 90,
          has_next: true,
          page: 3
        }
      )
    });
    const result = await fetchMysekaiFixturePage(api, "jp", {
      cat: "fixtures",
      q: "chair",
      page: 3,
      genre: 2,
      sub: 4,
      tag: 9,
      order: "asc"
    });

    expect(calls).toEqual([
      [
        "mysekaiFixtures/jp/list",
        {
          page: 3,
          page_size: MYSEKAI_PAGE_SIZE,
          sort_by: "id",
          sort_order: "asc",
          name: "chair",
          main_genre_id: 2,
          sub_genre_id: 4,
          tag_id: 9
        }
      ]
    ]);
    expect(result).toMatchObject({ total: 90, hasNext: true, page: 3 });
    expect(result.items).toHaveLength(1);
    expect(result.items[0]).toMatchObject({ id: 5, name: "Chair", mainGenreId: 2 });
  });

  it("leaves out unset filters and ignores a sub-genre without a genre", async () => {
    const { api, calls } = fakeApi();
    await fetchMysekaiFixturePage(api, "jp", {
      cat: "fixtures",
      q: "",
      page: 1,
      genre: null,
      sub: 4,
      tag: null,
      order: "desc"
    });
    expect(calls[0]?.[1]).toMatchObject({
      name: undefined,
      main_genre_id: undefined,
      sub_genre_id: undefined,
      tag_id: undefined,
      sort_order: "desc"
    });

    await fetchMysekaiFixturePage(api, "jp", {
      cat: "fixtures",
      q: "",
      page: 1,
      genre: 1,
      sub: null,
      tag: null,
      order: "desc"
    });
    expect(calls[1]?.[1]).toMatchObject({ main_genre_id: 1, sub_genre_id: undefined });
  });

  it("reads the genres and the filterable tags", async () => {
    const { api, calls } = fakeApi({
      "mysekaiFixtures/kr/filters": {
        mainGenres: [
          { id: 1, name: "Chairs", subGenres: [{ id: 11, name: "Stools" }] },
          { name: "no id" }
        ],
        tags: [
          { id: 3, name: "Miku", mysekaiFixtureTagType: "game_character", externalId: 21 },
          { id: 4, name: "Misc", mysekaiFixtureTagType: "none" }
        ]
      }
    });
    const filters = await fetchMysekaiFixtureFilters(api, "kr");

    expect(calls[0]?.[0]).toBe("mysekaiFixtures/kr/filters");
    expect(filters.mainGenres).toEqual([
      { id: 1, name: "Chairs", subGenres: [{ id: 11, name: "Stools" }] }
    ]);
    expect(filters.tags.map((tag) => tag.id)).toEqual([3]);
  });

  it("loads a fixture's detail, or answers 404", async () => {
    const { api } = fakeApi({
      "mysekaiFixtures/jp/12": {
        id: 12,
        name: "Sofa",
        colorCode: "#fff",
        anotherColors: [{ colorCode: "#fff" }, { colorCode: "#000" }],
        blueprint: { isEnableSketch: true, craftCountLimit: 2, materialCosts: [] },
        characterBonus: { gameCharacterIds: [21], bonusRate: 1.5 }
      },
      "mysekaiFixtures/jp/13": {}
    });
    const data = await loadMysekaiFixture(api, "jp", 12);

    expect(data.region).toBe("jp");
    expect(data.fixture).toMatchObject({
      id: 12,
      colors: ["#fff", "#000"],
      characterBonus: { characterIds: [21], rate: 1.5 },
      blueprint: { sketchable: true, craftLimit: 2 }
    });
    await expect(loadMysekaiFixture(api, "jp", 13)).rejects.toMatchObject({ status: 404 });
  });
});

describe("the secret shop", () => {
  const shopItem = (
    id: number,
    type: string,
    names: string[],
    seq?: number
  ): Record<string, unknown> => ({
    id,
    seq,
    mysekaiShopType: type,
    resources: names.map((name) => ({ resourceType: `mysekai_${type}`, name }))
  });
  const items = [
    shopItem(1, "material", ["Iron"], 3),
    shopItem(2, "tool", ["Pickaxe"], 1),
    shopItem(3, "material", ["Gold", "Iron plate"]),
    { id: 4, mysekaiShopType: "material", resources: [{ resourceType: "mysekai_material" }] }
  ];

  it("lists the items in the game's order", async () => {
    const { api, calls } = fakeApi({ "mysekaiShops/jp/list": page(items) });
    const result = await fetchMysekaiShopPage(api, "jp", { cat: "shop", q: "", type: null });

    expect(calls[0]).toEqual(["mysekaiShops/jp/list", { page: 1, page_size: 100 }]);
    // Items without a seq sort by their ID.
    expect(result.items.map((item) => item.id)).toEqual([2, 1, 3, 4]);
    expect(result).toMatchObject({ total: 4, hasNext: false, page: 1 });
  });

  it("filters by type and by resource name, ignoring case", async () => {
    const { api } = fakeApi({ "mysekaiShops/jp/list": page(items) });
    const byType = await fetchMysekaiShopPage(api, "jp", { cat: "shop", q: "", type: "tool" });
    expect(byType.items.map((item) => item.id)).toEqual([2]);

    const byName = await fetchMysekaiShopPage(api, "jp", { cat: "shop", q: "IRON", type: null });
    expect(byName.items.map((item) => item.id)).toEqual([1, 3]);

    const both = await fetchMysekaiShopPage(api, "jp", {
      cat: "shop",
      q: "iron",
      type: "tool"
    });
    expect(both.items).toEqual([]);
  });
});

describe("photo frames", () => {
  it("lists the frames by seq, then by ID", async () => {
    const { api, calls } = fakeApi({
      "mysekaiPhotoDecorations/en/list": page([
        { id: 4, name: "D", seq: 2 },
        { id: 2, name: "B", seq: 1 },
        { id: 3, name: "C", seq: 1 },
        { id: 1, name: "A", description: "A" },
        { name: "no id" }
      ])
    });
    const result = await fetchMysekaiFramePage(api, "en");

    expect(calls[0]?.[0]).toBe("mysekaiPhotoDecorations/en/list");
    // A frame without a seq sorts by its ID, here 1.
    expect(result.items.map((frame) => frame.id)).toEqual([1, 2, 3, 4]);
    expect(result.items[0]?.description).toBeNull();
    expect(result).toMatchObject({ total: 4, hasNext: false, page: 1 });
  });
});

describe("sound tracks", () => {
  const record = (id: number, trackId: number, type = "music_sound_track") => ({
    id,
    mysekaiMusicTrackType: type,
    soundTrack: { id: trackId, title: `Track ${trackId}`, musicSoundTrackCategoryId: 2 }
  });

  it("asks for the sound track records of a category and drops other records", async () => {
    const { api, calls } = fakeApi({
      "mysekaiMusicRecords/jp/list": page([record(1, 10), record(2, 11, "music")], {
        total: 60,
        has_next: true,
        page: 2
      })
    });
    const result = await fetchMysekaiSoundtrackPage(api, "jp", {
      cat: "soundtracks",
      q: "track",
      page: 2,
      category: 2
    });

    expect(calls).toEqual([
      [
        "mysekaiMusicRecords/jp/list",
        {
          page: 2,
          page_size: MYSEKAI_PAGE_SIZE,
          track_type: "music_sound_track",
          name: "track",
          sound_track_category_id: 2
        }
      ]
    ]);
    expect(result.items.map((item) => [item.id, item.trackId, item.categoryId])).toEqual([
      [1, 10, 2]
    ]);
    expect(result).toMatchObject({ total: 60, hasNext: true, page: 2 });
  });

  it("leaves out an empty search and no category", async () => {
    const { api, calls } = fakeApi();
    await fetchMysekaiSoundtrackPage(api, "jp", {
      cat: "soundtracks",
      q: "",
      page: 1,
      category: null
    });
    expect(calls[0]?.[1]).toMatchObject({ name: undefined, sound_track_category_id: undefined });
  });

  it("reads the categories", async () => {
    const { api, calls } = fakeApi({
      "mysekaiMusicRecords/jp/filters": {
        soundTrackCategories: [{ id: 1, name: "Calm" }, { name: "no id" }]
      }
    });
    const categories = await fetchMysekaiSoundtrackCategories(api, "jp");

    expect(calls[0]?.[0]).toBe("mysekaiMusicRecords/jp/filters");
    expect(categories.map((category) => [category.id, category.name])).toEqual([[1, "Calm"]]);
  });
});
