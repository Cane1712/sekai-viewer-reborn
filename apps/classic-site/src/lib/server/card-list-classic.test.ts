import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCardsByRegionList, fetchCardRawExtras } = vi.hoisted(() => ({
  getCardsByRegionList: vi.fn(),
  fetchCardRawExtras: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({ getCardsByRegionList }));
vi.mock("./card-raw", () => ({ fetchCardRawExtras }));

import { DEFAULT_CARD_LIST_QUERY_STATE } from "#classic/card-list-query.js";
import type { CardListItem } from "#content/lib/server/card-list.js";
import { fetchClassicCardListPage, sortCardListItems } from "./card-list-classic";

const card = (id: number) => ({ id, releaseAt: id, cardRarityType: "rarity_4" });

beforeEach(() => {
  vi.resetAllMocks();
});

describe("classic card list in release order", () => {
  it("reads every page of the filtered list", async () => {
    getCardsByRegionList.mockImplementation(async ({ query }: { query: { page: number } }) => ({
      data: { items: [card(query.page)], pagination: { total_pages: 3 } }
    }));
    const page = await fetchClassicCardListPage("https://api.test/a", "jp", {
      ...DEFAULT_CARD_LIST_QUERY_STATE
    });
    expect(page.items.map((item) => item.id)).toEqual(["3", "2", "1"]);
    expect(getCardsByRegionList).toHaveBeenCalledTimes(3);
  });

  it("refuses a page count beyond the limit instead of requesting every page", async () => {
    getCardsByRegionList.mockResolvedValue({
      data: { items: [card(1)], pagination: { total_pages: 10_000 } }
    });
    await expect(
      fetchClassicCardListPage("https://api.test/b", "jp", { ...DEFAULT_CARD_LIST_QUERY_STATE })
    ).rejects.toThrow();
    expect(getCardsByRegionList).toHaveBeenCalledTimes(1);
  });

  it("fails when a later page fails", async () => {
    getCardsByRegionList.mockImplementation(async ({ query }: { query: { page: number } }) =>
      query.page === 2
        ? { error: { message: "upstream" } }
        : { data: { items: [card(query.page)], pagination: { total_pages: 3 } } }
    );
    await expect(
      fetchClassicCardListPage("https://api.test/c", "jp", { ...DEFAULT_CARD_LIST_QUERY_STATE })
    ).rejects.toThrow();
  });
});

describe("classic card list in power order", () => {
  const sortByPower = async (baseUrl: string) => {
    getCardsByRegionList.mockResolvedValue({
      data: { items: [card(1), card(2)], pagination: { total_pages: 1 } }
    });
    const onIncomplete = vi.fn();
    const page = await fetchClassicCardListPage(
      baseUrl,
      "jp",
      { ...DEFAULT_CARD_LIST_QUERY_STATE, sortBy: "power", sortOrder: "desc" },
      1,
      onIncomplete
    );
    return { ids: page.items.map((item) => item.id), incomplete: onIncomplete.mock.calls.length };
  };

  it("sorts by the powers of the raw card table", async () => {
    fetchCardRawExtras.mockResolvedValue(
      new Map([
        [1, { power: 300 }],
        [2, { power: 100 }]
      ])
    );
    expect(await sortByPower("https://api.test/power-a")).toEqual({
      ids: ["1", "2"],
      incomplete: 0
    });
  });

  it("reports the list incomplete when the powers could not be read", async () => {
    fetchCardRawExtras.mockResolvedValue(null);
    expect(await sortByPower("https://api.test/power-b")).toEqual({
      ids: ["1", "2"],
      incomplete: 1
    });
  });
});

describe("classic card list in API order", () => {
  it("passes the filters and the id sort to the API and keeps the API's page", async () => {
    getCardsByRegionList.mockResolvedValue({
      data: { items: [card(5)], pagination: { total: 30, total_pages: 2 } }
    });
    const page = await fetchClassicCardListPage(
      "https://api.test/api-a",
      "jp",
      {
        ...DEFAULT_CARD_LIST_QUERY_STATE,
        sortBy: "id",
        sortOrder: "asc",
        name: "Smile",
        unit: ["street"],
        character: ["5", "6"],
        skill: ["score_up"],
        type: ["normal", "birthday"],
        attr: ["cool"],
        rarity: ["rarity_4"],
        supportUnit: ["idol"],
        has3dmvCutIn: true,
        spoiler: true
      },
      2,
      undefined,
      12
    );
    expect(getCardsByRegionList).toHaveBeenCalledWith({
      baseUrl: "https://api.test/api-a",
      path: { region: "jp" },
      query: {
        page: 2,
        page_size: 12,
        spoiler: true,
        sort_by: "id",
        sort_order: "asc",
        name: "Smile",
        character: "5,6",
        skill: "score_up",
        type: "normal,birthday",
        attr: "cool",
        rarity: "rarity_4",
        supportUnit: "idol",
        has3dmvCutIn: true
      }
    });
    expect(page.items.map((item) => item.id)).toEqual(["5"]);
    expect(page.pagination).toMatchObject({ page: 2, total: 30, totalPages: 2 });
  });

  it("filters by the unit only when no character is chosen", async () => {
    getCardsByRegionList.mockResolvedValue({ data: { items: [], pagination: {} } });
    await fetchClassicCardListPage("https://api.test/api-b", "jp", {
      ...DEFAULT_CARD_LIST_QUERY_STATE,
      sortBy: "prefix",
      unit: ["idol", "street"]
    });
    expect(getCardsByRegionList).toHaveBeenCalledWith(
      expect.objectContaining({
        query: {
          page: 1,
          page_size: 24,
          spoiler: false,
          sort_by: "prefix",
          sort_order: "desc",
          unit: "idol,street"
        }
      })
    );
  });

  it("answers a repeated page from the cache", async () => {
    getCardsByRegionList.mockResolvedValue({ data: { items: [card(1)], pagination: {} } });
    const query = { ...DEFAULT_CARD_LIST_QUERY_STATE, sortBy: "id" as const };
    await fetchClassicCardListPage("https://api.test/api-c", "jp", query);
    await fetchClassicCardListPage("https://api.test/api-c", "jp", query);
    expect(getCardsByRegionList).toHaveBeenCalledTimes(1);
  });

  it("fails when the API answers an error", async () => {
    getCardsByRegionList.mockResolvedValue({ error: { message: "upstream" } });
    await expect(
      fetchClassicCardListPage("https://api.test/api-d", "jp", {
        ...DEFAULT_CARD_LIST_QUERY_STATE,
        sortBy: "id"
      })
    ).rejects.toThrow("Failed to load cards.");
  });
});

describe("classic card list sorted here", () => {
  it("counts the pages from the total when the API gives no page count", async () => {
    getCardsByRegionList.mockImplementation(async ({ query }: { query: { page: number } }) => ({
      data: { items: [card(query.page)], pagination: { total: 150 } }
    }));
    const page = await fetchClassicCardListPage("https://api.test/sort-a", "jp", {
      ...DEFAULT_CARD_LIST_QUERY_STATE,
      sortOrder: "asc"
    });
    expect(page.items.map((item) => item.id)).toEqual(["1", "2"]);
    expect(getCardsByRegionList).toHaveBeenCalledTimes(2);
  });

  it("reads one page when the API gives neither count", async () => {
    getCardsByRegionList.mockResolvedValue({
      data: { items: [card(1), card(2)], pagination: {} }
    });
    await fetchClassicCardListPage("https://api.test/sort-b", "jp", {
      ...DEFAULT_CARD_LIST_QUERY_STATE
    });
    expect(getCardsByRegionList).toHaveBeenCalledTimes(1);
  });

  it("sorts by rarity with ties in id order and pages the result", async () => {
    getCardsByRegionList.mockResolvedValue({
      data: {
        items: [
          { id: 1, cardRarityType: "rarity_2" },
          { id: 2, cardRarityType: "rarity_4" },
          { id: 3, cardRarityType: "rarity_birthday" },
          { id: 4, cardRarityType: "rarity_4" }
        ],
        pagination: { total_pages: 1 }
      }
    });
    const query = { ...DEFAULT_CARD_LIST_QUERY_STATE, sortBy: "rarity" as const };
    const first = await fetchClassicCardListPage(
      "https://api.test/sort-c",
      "jp",
      query,
      1,
      () => {},
      3
    );
    const second = await fetchClassicCardListPage(
      "https://api.test/sort-c",
      "jp",
      query,
      2,
      () => {},
      3
    );
    expect(first.items.map((item) => item.id)).toEqual(["2", "4", "1"]);
    expect(first.pagination).toEqual({
      page: 1,
      pageSize: 3,
      hasNext: true,
      total: 4,
      totalPages: 2
    });
    expect(second.items.map((item) => item.id)).toEqual(["3"]);
    expect(second.pagination.hasNext).toBe(false);
    expect(getCardsByRegionList).toHaveBeenCalledTimes(1);
  });

  it("does not read the powers for another sort", async () => {
    getCardsByRegionList.mockResolvedValue({ data: { items: [], pagination: {} } });
    const onIncomplete = vi.fn();
    const page = await fetchClassicCardListPage(
      "https://api.test/sort-d",
      "jp",
      { ...DEFAULT_CARD_LIST_QUERY_STATE, sortBy: "rarity" },
      1,
      onIncomplete
    );
    expect(fetchCardRawExtras).not.toHaveBeenCalled();
    expect(onIncomplete).not.toHaveBeenCalled();
    expect(page.pagination.totalPages).toBe(1);
  });
});

describe("sortCardListItems", () => {
  const item = (
    id: number,
    releaseAt: CardListItem["releaseAt"],
    archivePublishedAt: CardListItem["archivePublishedAt"] = null
  ): CardListItem => ({
    id: String(id),
    prefix: "",
    assetBundleName: null,
    attr: null,
    rarityType: null,
    characterId: null,
    characterName: null,
    unit: null,
    supportUnit: null,
    skillKey: null,
    cardSupplyType: null,
    initialSpecialTrainingStatus: null,
    releaseAt,
    archivePublishedAt,
    seq: null
  });
  const ids = (items: CardListItem[]) => items.map((entry) => entry.id);

  it("reads release times given as numbers, numeric text or dates", () => {
    const items = [
      item(1, "2021-01-01T00:00:00Z"),
      item(2, "1600000000000"),
      item(3, 1700000000000),
      item(4, "2020-01-01")
    ];
    expect(ids(sortCardListItems(items, "releaseAt", "asc"))).toEqual(["4", "2", "1", "3"]);
  });

  it("counts a missing or unreadable release time as 0", () => {
    const items = [
      item(4, 5),
      item(3, null),
      item(2, "  "),
      item(1, "not a date"),
      item(5, Number.NaN)
    ];
    expect(ids(sortCardListItems(items, "releaseAt", "desc"))).toEqual(["4", "1", "2", "3", "5"]);
  });

  it("sorts TW, KR and CN by the archive date", () => {
    const items = [item(1, 2, 20), item(2, 1, 10)];
    expect(ids(sortCardListItems(items, "releaseAt", "asc", undefined, "tw"))).toEqual(["2", "1"]);
    expect(ids(sortCardListItems(items, "releaseAt", "desc", undefined, "kr"))).toEqual(["1", "2"]);
    expect(ids(sortCardListItems(items, "releaseAt", "asc", undefined, "en"))).toEqual(["2", "1"]);
  });

  it("sorts by id for the API sorts and treats every power as 0 by default", () => {
    const items = [item(2, 0), item(10, 0), item(1, 0)];
    expect(ids(sortCardListItems(items, "id", "desc"))).toEqual(["10", "2", "1"]);
    expect(ids(sortCardListItems(items, "power", "desc"))).toEqual(["1", "2", "10"]);
  });
});
