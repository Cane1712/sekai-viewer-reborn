import { beforeEach, describe, expect, it, vi } from "vitest";

const sdk = vi.hoisted(() => ({
  getHonorGroupsByRegionList: vi.fn(),
  getBondsHonorsByRegionList: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => sdk);
vi.mock("#content/lib/server/config.js", () => ({
  getMasterApiBaseUrl: () => "https://master-api.test"
}));
const { fetchMissionCharacterOptions } = vi.hoisted(() => ({
  fetchMissionCharacterOptions: vi.fn()
}));
vi.mock("#content/lib/server/mission-characters.js", () => ({ fetchMissionCharacterOptions }));

import { clearHonorIndexCache } from "#classic/server/honor-index.js";
import { load } from "./+page.server";

type Paged = { items: { id: number; name: string | null }[]; pagination: Record<string, unknown> };
type LoadResult = {
  region: string;
  page: number;
  kind: "others" | "bonds";
  query: Record<string, unknown>;
  bondsQuery: Record<string, unknown>;
  catalogue: Promise<Paged | null> | null;
  bondsCatalogue: Promise<Paged | null> | null;
  honorTypes: Promise<string[]>;
};

const runLoad = async (region: string, search = "") =>
  (await load({
    params: { region },
    url: new URL(`http://localhost/classic/honors/${region}${search}`),
    locals: {}
  } as Parameters<typeof load>[0])) as unknown as LoadResult;

const group = (id: number, honorType: string, honorIds: number[]) => ({
  id,
  name: `Group ${id}`,
  honorType,
  honors: honorIds.map((honorId, index) => ({
    id: honorId,
    seq: 100 - honorId,
    groupId: id,
    name: `Title ${honorId}`,
    honorRarity: "low",
    levels: [{ honorId, level: index + 1, description: `Reach ${honorId}` }]
  }))
});

const pageOf = (items: unknown[]) => ({
  data: {
    items,
    pagination: { page: 1, page_size: 24, total: items.length, total_pages: 1, has_next: false }
  }
});

const bonds = (id: number, groupId: number, first: number, second: number) => ({
  id,
  bondsGroupId: groupId,
  seq: id,
  name: `Pair ${id}`,
  honorRarity: "low",
  levels: [{ level: 1, description: "Rank 5" }],
  words: [],
  characterUnit1: { id: first, gameCharacterId: first, unit: "light_sound" },
  characterUnit2: { id: second, gameCharacterId: second, unit: "light_sound" }
});

describe("titles page load", () => {
  beforeEach(() => {
    clearHonorIndexCache();
    sdk.getHonorGroupsByRegionList.mockReset();
    sdk.getBondsHonorsByRegionList.mockReset();
    fetchMissionCharacterOptions.mockReset();
    fetchMissionCharacterOptions.mockResolvedValue([{ id: 1, name: "Ichika" }]);
    sdk.getHonorGroupsByRegionList.mockResolvedValue(
      pageOf([group(1, "event", [11, 12]), group(2, "character", [21])])
    );
    sdk.getBondsHonorsByRegionList.mockResolvedValue(
      pageOf([bonds(101, 10, 1, 2), bonds(102, 10, 1, 2), bonds(201, 20, 2, 3)])
    );
  });

  it("streams one page of titles filtered by type, with the types found", async () => {
    const result = await runLoad("invalid", "?honor_type=event&sort_order=desc&page=1");
    expect(result.region).toBe("jp");
    expect(result.kind).toBe("others");
    expect(result.bondsCatalogue).toBeNull();
    const page = await result.catalogue;
    expect(page?.items.map((honor) => honor.id)).toEqual([12, 11]);
    expect(page?.pagination).toMatchObject({ page: 1, total: 2, hasNext: false });
    await expect(result.honorTypes).resolves.toEqual(["event", "character"]);
  });

  it("keeps one title per group and searches names", async () => {
    const once = await (await runLoad("jp", "?group_once=1")).catalogue;
    expect(once?.items.map((honor) => honor.id)).toEqual([11, 21]);
    const named = await (await runLoad("jp", "?name=title%2021")).catalogue;
    expect(named?.items.map((honor) => honor.id)).toEqual([21]);
  });

  it("sorts by sequence", async () => {
    const page = await (await runLoad("jp", "?sort_by=seq")).catalogue;
    expect(page?.items.map((honor) => honor.id)).toEqual([21, 12, 11]);
  });

  it("serves Kizuna titles by character pair with the character list", async () => {
    const result = await runLoad("tw", "?honor_type=bonds&chara1=1&group_once=1");
    expect(result.kind).toBe("bonds");
    expect(result.catalogue).toBeNull();
    const page = await result.bondsCatalogue;
    expect(page?.items.map((honor) => honor.id)).toEqual([101]);
    expect(fetchMissionCharacterOptions).toHaveBeenCalledWith(
      "https://master-api.test",
      "tw",
      expect.any(Function)
    );
    expect(sdk.getHonorGroupsByRegionList).not.toHaveBeenCalled();
  });

  it("streams null when the titles cannot be loaded", async () => {
    sdk.getHonorGroupsByRegionList.mockResolvedValue({ error: { code: "DOWN" } });
    await expect((await runLoad("jp")).catalogue).resolves.toBeNull();
    await expect((await runLoad("jp")).honorTypes).resolves.toEqual([]);
  });
});
