import { beforeEach, describe, expect, it, vi } from "vitest";

const sources = vi.hoisted(() => ({ getCardsByRegionList: vi.fn() }));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getCardsByRegionList: sources.getCardsByRegionList
}));

import { loadCardIndex, toIndexedCard } from "./gacha-card-index";

beforeEach(() => {
  sources.getCardsByRegionList.mockReset();
});

describe("indexed cards", () => {
  it("reads the nested character, rarity and supply of an API card", () => {
    expect(
      toIndexedCard({
        id: 1,
        character: { id: 21 },
        attr: "cute",
        cardRarity: { cardRarityType: "rarity_4" },
        supportUnit: "street",
        cardSupply: { cardSupplyType: "birthday" },
        releaseAt: 100,
        assetbundleName: "res001",
        prefix: "A card",
        initialSpecialTrainingStatus: "done"
      })
    ).toEqual({
      id: 1,
      characterId: 21,
      attr: "cute",
      rarityType: "rarity_4",
      supportUnit: "street",
      supplyType: "birthday",
      releaseAt: 100,
      assetbundleName: "res001",
      prefix: "A card",
      initialSpecialTrainingStatus: "done"
    });
  });

  it("falls back to the flat raw-table fields", () => {
    expect(
      toIndexedCard({
        id: 2,
        character: [],
        characterId: 5,
        cardRarityType: "rarity_birthday",
        cardSupplyType: "normal",
        archivePublishedAt: 200,
        attr: ""
      })
    ).toEqual({
      id: 2,
      characterId: 5,
      attr: null,
      rarityType: "rarity_birthday",
      supportUnit: null,
      supplyType: "normal",
      releaseAt: 200,
      assetbundleName: null,
      prefix: null,
      initialSpecialTrainingStatus: null
    });
  });

  it("skips a card without an id or a character", () => {
    expect(toIndexedCard({ characterId: 1 })).toBeNull();
    expect(toIndexedCard({ id: 3, character: null })).toBeNull();
  });
});

describe("card index loading", () => {
  it("reads every page into a map by id and caches it per region and spoiler setting", async () => {
    sources.getCardsByRegionList
      .mockResolvedValueOnce({
        data: { items: [{ id: 1, characterId: 1 }, { id: 0.5 }], pagination: { total_pages: 2 } }
      })
      .mockResolvedValueOnce({ data: { items: [{ id: 2, characterId: 2 }] } });
    const index = await loadCardIndex("https://api.test", "jp", false);
    expect([...index.keys()]).toEqual([1, 2]);
    expect(sources.getCardsByRegionList).toHaveBeenLastCalledWith({
      baseUrl: "https://api.test/api/v1",
      path: { region: "jp" },
      query: { page: 2, page_size: 100, spoiler: false, sort_by: "id", sort_order: "asc" }
    });
    expect(await loadCardIndex("https://api.test", "jp", false)).toBe(index);
    expect(sources.getCardsByRegionList).toHaveBeenCalledTimes(2);
  });

  it("reads an empty page as no cards", async () => {
    sources.getCardsByRegionList.mockResolvedValue({ data: {} });
    expect((await loadCardIndex("https://api.test", "tw", false)).size).toBe(0);
  });

  it("does not cache a failed load", async () => {
    sources.getCardsByRegionList.mockResolvedValueOnce({ error: "boom" });
    await expect(loadCardIndex("https://api.test", "en", true)).rejects.toThrow(
      "Failed to load cards."
    );
    sources.getCardsByRegionList.mockResolvedValueOnce({
      data: { items: [{ id: 7, characterId: 3 }] }
    });
    expect([...(await loadCardIndex("https://api.test", "en", true)).keys()]).toEqual([7]);
  });
});
