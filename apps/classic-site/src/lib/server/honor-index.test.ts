import { beforeEach, describe, expect, it, vi } from "vitest";

const sources = vi.hoisted(() => ({
  getHonorGroupsByRegionList: vi.fn(),
  getBondsHonorsByRegionList: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getHonorGroupsByRegionList: sources.getHonorGroupsByRegionList,
  getBondsHonorsByRegionList: sources.getBondsHonorsByRegionList
}));

import type { HonorListQuery, BondsHonorListQuery } from "#classic/honor-query.js";
import {
  cachedValue,
  clearHonorIndexCache,
  fetchBondsHonorIndex,
  fetchHonorIndex,
  queryBondsHonors,
  queryHonors,
  type HonorIndex,
  type IndexedBondsHonor
} from "./honor-index";

const group = (id: number, honorType: string | null, honors: unknown[]) => ({
  id,
  name: `Group ${id}`,
  honorType,
  honors
});
const page = (items: unknown[], pagination?: Record<string, unknown>) => ({
  data: pagination ? { items, pagination } : { items }
});
const bonds = (id: number, extra: Record<string, unknown> = {}) => ({
  id,
  bondsGroupId: id,
  name: `Bonds ${id}`,
  ...extra
});

beforeEach(() => {
  clearHonorIndexCache();
  sources.getHonorGroupsByRegionList.mockReset();
  sources.getBondsHonorsByRegionList.mockReset();
});

describe("honor index loading", () => {
  it("lists every title in id order with its group, and the title types once each", async () => {
    sources.getHonorGroupsByRegionList.mockResolvedValue(
      page(
        [
          group(1, "event", [
            { id: 30, name: "Thirty" },
            { id: 10, name: "Ten" }
          ]),
          group(2, "event", [{ id: 20, name: "Twenty" }]),
          group(3, null, [{ id: 5, name: "Five" }]),
          group(4, "rank_match", [])
        ],
        { page: 1, total_pages: 1, has_next: false }
      )
    );
    const index = await fetchHonorIndex("https://api.test", "jp");
    expect(index.honors.map((honor) => honor.id)).toEqual([5, 10, 20, 30]);
    expect(index.byId.get(20)?.group?.honorType).toBe("event");
    expect(index.honorTypes).toEqual(["event", "rank_match"]);
    expect(sources.getHonorGroupsByRegionList).toHaveBeenCalledWith({
      baseUrl: "https://api.test/api/v1",
      path: { region: "jp" },
      query: { page: 1, page_size: 24, sort_by: "id", sort_order: "asc" }
    });
  });

  it("loads the remaining pages in parallel once the first reports their count", async () => {
    sources.getHonorGroupsByRegionList.mockImplementation(
      async ({ query }: { query: { page: number } }) =>
        page([group(query.page, "event", [{ id: query.page }])], {
          page: query.page,
          total_pages: 3,
          has_next: query.page < 3
        })
    );
    const index = await fetchHonorIndex("https://api.test", "en");
    expect(index.honors.map((honor) => honor.id)).toEqual([1, 2, 3]);
    expect(sources.getHonorGroupsByRegionList).toHaveBeenCalledTimes(3);
  });

  it("counts the pages from the total when no page count is reported", async () => {
    const fullPage = Array.from({ length: 24 }, (_, index) => bonds(index + 1));
    sources.getBondsHonorsByRegionList
      .mockResolvedValueOnce(page(fullPage, { total: 25 }))
      .mockResolvedValueOnce(page([bonds(25)], { total: 25 }));
    const index = await fetchBondsHonorIndex("https://api.test", "jp");
    expect(index).toHaveLength(25);
    expect(sources.getBondsHonorsByRegionList).toHaveBeenCalledTimes(2);
  });

  it("follows the pages one by one without a count", async () => {
    const fullPage = Array.from({ length: 24 }, (_, index) => bonds(index + 1));
    sources.getBondsHonorsByRegionList
      .mockResolvedValueOnce(page(fullPage))
      .mockResolvedValueOnce(page(fullPage.map((item) => bonds(item.id + 24))))
      .mockResolvedValueOnce(page([bonds(49)]));
    const index = await fetchBondsHonorIndex("https://api.test", "tw");
    expect(index.map((entry) => entry.honor.id)).toHaveLength(49);
    expect(sources.getBondsHonorsByRegionList).toHaveBeenCalledTimes(3);
    expect(sources.getBondsHonorsByRegionList).toHaveBeenLastCalledWith(
      expect.objectContaining({
        query: { page: 3, page_size: 24, sort_by: "id", sort_order: "asc" }
      })
    );
  });

  it("gives up past a hundred pages, counted or followed", async () => {
    sources.getHonorGroupsByRegionList.mockResolvedValue(
      page([group(1, null, [])], { total_pages: 101, has_next: true })
    );
    await expect(fetchHonorIndex("https://api.test", "kr")).rejects.toThrow(
      "honor groups exceeded 100 pages."
    );
    sources.getBondsHonorsByRegionList.mockImplementation(async () =>
      page(Array.from({ length: 24 }, (_, index) => bonds(index + 1)))
    );
    await expect(fetchBondsHonorIndex("https://api.test", "kr")).rejects.toThrow(
      "bonds honors exceeded 100 pages."
    );
    expect(sources.getBondsHonorsByRegionList).toHaveBeenCalledTimes(100);
  });

  it("rejects a failed page or one without items", async () => {
    sources.getHonorGroupsByRegionList.mockResolvedValueOnce({ error: "boom" });
    await expect(fetchHonorIndex("https://api.test", "cn")).rejects.toThrow(
      "Failed to load honor groups."
    );
    sources.getHonorGroupsByRegionList.mockResolvedValueOnce({ data: { items: "none" } });
    await expect(fetchHonorIndex("https://api.test", "cn")).rejects.toThrow(
      "honor groups returned invalid items."
    );
  });

  it("orders Kizuna titles by their seq, or their id without one, and skips invalid rows", async () => {
    sources.getBondsHonorsByRegionList.mockResolvedValue(
      page([bonds(1, { seq: 7 }), bonds(2), { id: 3 }], { has_next: false })
    );
    expect(
      (await fetchBondsHonorIndex("https://api.test", "cn")).map(({ honor, seq }) => [
        honor.id,
        seq
      ])
    ).toEqual([
      [1, 7],
      [2, 2]
    ]);
  });
});

describe("honor index cache", () => {
  it("answers the same value within the hour and loads it once", async () => {
    const load = vi.fn(async () => "value");
    const first = cachedValue("key", load);
    expect(cachedValue("key", load)).toBe(first);
    expect(await first).toBe("value");
    expect(load).toHaveBeenCalledTimes(1);
  });

  it("forgets a failure so the next request retries", async () => {
    const load = vi
      .fn<() => Promise<string>>()
      .mockRejectedValueOnce(new Error("down"))
      .mockResolvedValueOnce("value");
    await expect(cachedValue("retry", load)).rejects.toThrow("down");
    expect(await cachedValue("retry", load)).toBe("value");
    expect(load).toHaveBeenCalledTimes(2);
  });
});

const honor = (
  id: number,
  groupId: number | null,
  honorType: string,
  name: string,
  seq: number | null
) => ({
  id,
  assetBundleName: null,
  group: { id: groupId, name: null, honorType, backgroundAssetBundleName: null, frameName: null },
  groupId,
  honorMissionType: null,
  honorRarity: null,
  honorType: null,
  honorTypeId: null,
  levels: [],
  name,
  seq
});

const index: HonorIndex = (() => {
  const honors = [
    honor(1, 10, "event", "First Place", 3),
    honor(2, 10, "event", "Second Place", 1),
    honor(3, 20, "rank_match", "Master Rank", null),
    honor(4, null, "event", "Loose", 2)
  ];
  return { honors, byId: new Map(honors.map((entry) => [entry.id, entry])), honorTypes: [] };
})();

const honorQuery = (overrides: Partial<HonorListQuery> = {}): HonorListQuery => ({
  honorType: null,
  name: "",
  sortBy: "id",
  sortOrder: "asc",
  groupOnce: false,
  ...overrides
});

describe("title list query", () => {
  const ids = (query: Partial<HonorListQuery>, pageSize?: number) =>
    queryHonors(index, honorQuery(query), 1, pageSize).items.map((entry) => entry.id);

  it("filters by title type and a case-insensitive name", () => {
    expect(ids({ honorType: "event" })).toEqual([1, 2, 4]);
    expect(ids({ name: "PLACE" })).toEqual([1, 2]);
  });

  it("keeps one title per group when asked", () => {
    expect(ids({ groupOnce: true })).toEqual([1, 3, 4]);
  });

  it("sorts by seq, falling back to the id, in either direction", () => {
    expect(ids({ sortBy: "seq" })).toEqual([2, 4, 1, 3]);
    expect(ids({ sortOrder: "desc" })).toEqual([4, 3, 2, 1]);
  });

  it("pages the result", () => {
    expect(queryHonors(index, honorQuery(), 2, 3)).toEqual({
      items: [index.honors[3]],
      pagination: { page: 2, pageSize: 3, total: 4, hasNext: false }
    });
    expect(queryHonors(index, honorQuery(), 1, 3).pagination.hasNext).toBe(true);
  });
});

const unit = (gameCharacterId: number | null) => ({
  id: 1,
  gameCharacterId,
  unit: null,
  colorCode: null
});
const bondsEntry = (
  id: number,
  bondsGroupId: number,
  first: number | null,
  second: number | null,
  seq: number,
  name = `Pair ${id}`
): IndexedBondsHonor => ({
  honor: {
    id,
    bondsGroupId,
    name,
    honorRarity: null,
    levels: [],
    words: [],
    units: [first === null ? null : unit(first), second === null ? null : unit(second)],
    configurableUnitVirtualSinger: false
  },
  seq
});

const bondsIndex: IndexedBondsHonor[] = [
  bondsEntry(1, 100, 1, 2, 30),
  bondsEntry(2, 100, 1, 2, 20),
  bondsEntry(3, 200, 1, 21, 10, "Miku pair"),
  bondsEntry(4, 300, null, null, 40)
];

const bondsQuery = (overrides: Partial<BondsHonorListQuery> = {}): BondsHonorListQuery => ({
  character1: [],
  character2: [],
  name: "",
  sortBy: "id",
  sortOrder: "asc",
  groupOnce: false,
  ...overrides
});

describe("Kizuna list query", () => {
  const ids = (query: Partial<BondsHonorListQuery>) =>
    queryBondsHonors(bondsIndex, bondsQuery(query), 1).items.map((entry) => entry.id);

  it("filters by the pair's first and second character", () => {
    expect(ids({ character1: [1] })).toEqual([1, 2, 3]);
    expect(ids({ character2: [21] })).toEqual([3]);
    expect(ids({ character1: [1], character2: [2] })).toEqual([1, 2]);
  });

  it("filters by name and keeps one title per pair when asked", () => {
    expect(ids({ name: "miku" })).toEqual([3]);
    expect(ids({ groupOnce: true })).toEqual([1, 3, 4]);
  });

  it("sorts by the order key or the id", () => {
    expect(ids({ sortBy: "seq" })).toEqual([3, 2, 1, 4]);
    expect(ids({ sortBy: "seq", sortOrder: "desc" })).toEqual([4, 1, 2, 3]);
  });

  it("pages the result", () => {
    expect(queryBondsHonors(bondsIndex, bondsQuery(), 2, 3).pagination).toEqual({
      page: 2,
      pageSize: 3,
      total: 4,
      hasNext: false
    });
  });
});
