import { beforeEach, describe, expect, it, vi } from "vitest";

const { getCardsByRegionList, getCostume3DsByRegionList } = vi.hoisted(() => ({
  getCardsByRegionList: vi.fn(),
  getCostume3DsByRegionList: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getCardsByRegionList,
  getCostume3DsByRegionList
}));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.test"
}));

import {
  fetchCharacterCostumeGroup,
  fetchCharacterCostumeParts,
  fetchCharacterGalleryCards,
  fetchCharacterSupportUnits
} from "./character-game-data";

const part = (id: number, groupId: number, partType: string, colorId = 1) => ({
  id,
  groupId,
  colorId,
  partType,
  name: `Part ${id}`,
  characterId: 2,
  assetbundleName: `${partType}_${id}`
});

beforeEach(() => {
  vi.resetAllMocks();
});

describe("character game data", () => {
  it("reads every page of the character's first-color parts and splits them by type", async () => {
    getCostume3DsByRegionList.mockImplementation(
      async ({ query }: { query: { page: number } }) => ({
        data:
          query.page === 1
            ? { items: [part(1, 1, "head"), part(2, 1, "body")], pagination: { total_pages: 2 } }
            : { items: [part(3, 3, "hair"), part(4, 4, "body")], pagination: { total_pages: 2 } }
      })
    );

    const parts = await fetchCharacterCostumeParts("https://api.test", "jp", 2, false);

    expect(parts.body.map((entry) => entry.id)).toEqual([2, 4]);
    expect(parts.hair.map((entry) => entry.id)).toEqual([3]);
    expect(parts.head.map((entry) => entry.id)).toEqual([1]);
    expect(getCostume3DsByRegionList).toHaveBeenCalledTimes(2);
    expect(getCostume3DsByRegionList).toHaveBeenCalledWith({
      baseUrl: "https://api.test",
      path: { region: "jp" },
      query: {
        page: 2,
        page_size: 100,
        sort_by: "id",
        sort_order: "asc",
        character_id: "2",
        color_id: "1"
      }
    });
  });

  it("keeps one part type of a costume group for the dialog", async () => {
    getCostume3DsByRegionList.mockResolvedValue({
      data: {
        items: [part(10, 7, "body", 1), part(11, 7, "head", 1), part(12, 7, "body", 2)],
        pagination: { total_pages: 1 }
      }
    });

    const colors = await fetchCharacterCostumeGroup("https://api.test", "en", 2, 7, "body", false);

    expect(colors.map((entry) => [entry.id, entry.colorId])).toEqual([
      [10, 1],
      [12, 2]
    ]);
  });

  it("leaves out costume parts published after now unless spoiler is on", async () => {
    const future = Date.now() + 86_400_000;
    getCostume3DsByRegionList.mockResolvedValue({
      data: {
        items: [
          { ...part(1, 1, "body"), publishedAt: Date.now() - 86_400_000 },
          { ...part(2, 2, "body"), publishedAt: future },
          { ...part(3, 2, "body", 2), publishedAt: future }
        ],
        pagination: { total_pages: 1 }
      }
    });

    const ids = async (spoiler: boolean) =>
      (await fetchCharacterCostumeParts("https://api.test", "jp", 2, spoiler)).body.map(
        (entry) => entry.id
      );
    expect(await ids(false)).toEqual([1]);
    expect(await ids(true)).toEqual([1, 2]);
    const colors = async (spoiler: boolean) =>
      (await fetchCharacterCostumeGroup("https://api.test", "jp", 2, 2, "body", spoiler)).map(
        (entry) => entry.id
      );
    expect(await colors(false)).toEqual([]);
    expect(await colors(true)).toEqual([2, 3]);
  });

  it("finds support units from released cards only unless spoiler is on", async () => {
    getCardsByRegionList.mockResolvedValue({
      data: { items: [{ id: 1 }], pagination: { total_pages: 1 } }
    });
    await fetchCharacterSupportUnits("https://api.test", "jp", 21, ["idol"]);
    await fetchCharacterSupportUnits("https://api.test", "jp", 21, ["idol"], true);
    expect(getCardsByRegionList.mock.calls.map(([options]) => options.query.spoiler)).toEqual([
      false,
      true
    ]);
  });

  it("reads the character's cards and marks trained birthday cards", async () => {
    getCardsByRegionList.mockResolvedValue({
      data: {
        items: [
          {
            id: 5,
            prefix: "Birthday",
            assetbundleName: "res001_no050",
            attr: "pure",
            cardRarity: { cardRarityType: "rarity_birthday" },
            initialSpecialTrainingStatus: "done"
          },
          { id: 6, cardRarity: { cardRarityType: "rarity_4" } }
        ],
        pagination: { total_pages: 1 }
      }
    });

    const cards = await fetchCharacterGalleryCards("https://api.test", "jp", 1, true);

    expect(cards).toEqual([
      {
        id: 5,
        prefix: "Birthday",
        assetbundleName: "res001_no050",
        attr: "pure",
        rarityType: "rarity_birthday",
        trained: true
      },
      {
        id: 6,
        prefix: null,
        assetbundleName: null,
        attr: null,
        rarityType: "rarity_4",
        trained: false
      }
    ]);
    expect(getCardsByRegionList).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ character: "1", spoiler: true, sort_by: "id" })
      })
    );
  });

  it("retries a failed page past the shared cache on a cold first view", async () => {
    const tries = new Map<number, number>();
    getCostume3DsByRegionList.mockImplementation(
      async ({ query, cache }: { query: { page: number }; cache?: string }) => {
        const count = (tries.get(query.page) ?? 0) + 1;
        tries.set(query.page, count);
        // The first request for every page fails, as the master API did on a cold start; the
        // retry must bypass the URL cache that would otherwise replay the failure.
        if (count === 1) return { error: { message: "cold" } };
        expect(cache).toBe("no-store");
        return {
          data: {
            items: [part(query.page, query.page, "body")],
            pagination: { total_pages: 3 }
          }
        };
      }
    );

    const parts = await fetchCharacterCostumeParts("https://api.test", "jp", 2, false);

    expect(parts.body.map((entry) => entry.id)).toEqual([1, 2, 3]);
    expect(getCostume3DsByRegionList).toHaveBeenCalledTimes(6);
  });

  it("fails when a page fails", async () => {
    getCostume3DsByRegionList.mockResolvedValue({ error: { message: "down" } });

    await expect(fetchCharacterCostumeParts("https://api.test", "jp", 2, false)).rejects.toThrow();
  });
});
