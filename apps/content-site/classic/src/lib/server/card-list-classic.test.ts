import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCardsByRegionList, fetchCardRawExtras } = vi.hoisted(() => ({
  getCardsByRegionList: vi.fn(),
  fetchCardRawExtras: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({ getCardsByRegionList }));
vi.mock("./card-raw", () => ({ fetchCardRawExtras }));

import { DEFAULT_CARD_LIST_QUERY_STATE } from "#classic/card-list-query.js";
import { fetchClassicCardListPage } from "./card-list-classic";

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
