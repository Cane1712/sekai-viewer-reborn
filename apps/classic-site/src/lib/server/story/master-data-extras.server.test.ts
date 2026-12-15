import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  fetchStoryCollection: vi.fn(),
  fetchCardListPage: vi.fn(),
  fetchRawMasterTable: vi.fn()
}));

vi.mock("#media-lab/lib/story/master-data-client.server.js", () => ({
  fetchStoryCollection: mocks.fetchStoryCollection,
  fetchCardListPage: mocks.fetchCardListPage
}));
vi.mock("#classic/server/master-db-raw.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#classic/server/master-db-raw.js")>()),
  fetchRawMasterTable: mocks.fetchRawMasterTable
}));

const { fetchEventStoryOutline, fetchStoryCardSummary, fetchStoryCardsByCharacter } =
  await import("./master-data-extras.server.js");

const page = (ids: number[], hasNext: boolean) => ({
  items: ids.map((id) => ({ id, name: `Card ${id}` })),
  pagination: { hasNext }
});

beforeEach(() => {
  vi.clearAllMocks();
});

describe("fetchStoryCardSummary", () => {
  it("finds the card in the region's card collection", async () => {
    const fetch = vi.fn();
    mocks.fetchStoryCollection.mockResolvedValue([
      { id: 1, name: "A" },
      { id: 2, name: "B" }
    ]);
    await expect(fetchStoryCardSummary("en", 2, { fetch })).resolves.toEqual({ id: 2, name: "B" });
    expect(mocks.fetchStoryCollection).toHaveBeenCalledWith("en", "cards", { fetch });
  });

  it("returns null for a card the region does not have", async () => {
    mocks.fetchStoryCollection.mockResolvedValue([{ id: 1, name: "A" }]);
    await expect(fetchStoryCardSummary("jp", 9)).resolves.toBeNull();
  });
});

describe("fetchStoryCardsByCharacter", () => {
  it("reads one page with classic's defaults when there is no next page", async () => {
    mocks.fetchCardListPage.mockResolvedValue(page([1, 2], false));
    await expect(fetchStoryCardsByCharacter("jp", 5)).resolves.toEqual([
      { id: 1, name: "Card 1" },
      { id: 2, name: "Card 2" }
    ]);
    expect(mocks.fetchCardListPage).toHaveBeenCalledTimes(1);
    expect(mocks.fetchCardListPage).toHaveBeenCalledWith(
      "jp",
      {
        page: 1,
        pageSize: 100,
        sortBy: "id",
        sortOrder: "asc",
        characters: ["5"],
        rarities: undefined,
        attrs: undefined,
        skills: undefined,
        spoiler: false
      },
      {}
    );
  });

  it("follows the pages and passes the filter to the API", async () => {
    mocks.fetchCardListPage
      .mockResolvedValueOnce(page([1], true))
      .mockResolvedValueOnce(page([2], true))
      .mockResolvedValueOnce(page([3], false));
    const fetch = vi.fn();
    const cards = await fetchStoryCardsByCharacter(
      "tw",
      7,
      { fetch },
      {
        rarities: ["rarity_4"],
        attrs: ["cool"],
        skills: ["score_up"],
        sortBy: "releaseAt",
        sortOrder: "desc",
        spoiler: true
      }
    );
    expect(cards.map((card) => card.id)).toEqual([1, 2, 3]);
    expect(mocks.fetchCardListPage).toHaveBeenLastCalledWith(
      "tw",
      {
        page: 3,
        pageSize: 100,
        sortBy: "releaseAt",
        sortOrder: "desc",
        characters: ["7"],
        rarities: ["rarity_4"],
        attrs: ["cool"],
        skills: ["score_up"],
        spoiler: true
      },
      { fetch }
    );
  });

  it("stops after twenty pages", async () => {
    mocks.fetchCardListPage.mockImplementation(async (_region, query: { page: number }) =>
      page([query.page], true)
    );
    const cards = await fetchStoryCardsByCharacter("jp", 1);
    expect(cards).toHaveLength(20);
    expect(mocks.fetchCardListPage).toHaveBeenCalledTimes(20);
  });
});

describe("fetchEventStoryOutline", () => {
  it("reads the outline from the raw event story table", async () => {
    mocks.fetchRawMasterTable.mockResolvedValue([
      { eventId: 1, outline: "First" },
      { eventId: 2, outline: "Second" }
    ]);
    await expect(fetchEventStoryOutline("jp", 2)).resolves.toBe("Second");
    expect(mocks.fetchRawMasterTable).toHaveBeenCalledWith("jp", "eventStories", {});
  });

  it("returns undefined for a region without raw master data", async () => {
    await expect(
      fetchEventStoryOutline("zz" as Parameters<typeof fetchEventStoryOutline>[0], 1)
    ).resolves.toBeUndefined();
    expect(mocks.fetchRawMasterTable).not.toHaveBeenCalled();
  });

  it("returns undefined when the table, the row or a usable outline is missing", async () => {
    mocks.fetchRawMasterTable.mockResolvedValueOnce(null);
    await expect(fetchEventStoryOutline("jp", 1)).resolves.toBeUndefined();
    mocks.fetchRawMasterTable.mockResolvedValueOnce([{ eventId: 2, outline: "Other" }]);
    await expect(fetchEventStoryOutline("jp", 1)).resolves.toBeUndefined();
    mocks.fetchRawMasterTable.mockResolvedValueOnce([{ eventId: 1, outline: "   " }]);
    await expect(fetchEventStoryOutline("jp", 1)).resolves.toBeUndefined();
    mocks.fetchRawMasterTable.mockResolvedValueOnce([{ eventId: 1, outline: 3 }]);
    await expect(fetchEventStoryOutline("jp", 1)).resolves.toBeUndefined();
  });
});
