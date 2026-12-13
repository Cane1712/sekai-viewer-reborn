import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { getBondsHonorsByRegionList, getHonorGroupsByRegionList } = vi.hoisted(() => ({
  getBondsHonorsByRegionList: vi.fn(),
  getHonorGroupsByRegionList: vi.fn()
}));
vi.mock("@platform/sekai-master-api-sdk", () => ({
  getBondsHonorsByRegionList,
  getHonorGroupsByRegionList
}));

const { getMasterApiBaseUrl } = vi.hoisted(() => ({
  getMasterApiBaseUrl: vi.fn(() => "https://master-api.test")
}));
vi.mock("#lib/server/config.js", () => ({ getMasterApiBaseUrl }));

const { fetchBondsHonorViewData } = vi.hoisted(() => ({ fetchBondsHonorViewData: vi.fn() }));
vi.mock("#lib/server/honor-list.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#lib/server/honor-list.js")>()),
  fetchBondsHonorViewData
}));

vi.mock("$app/env/private", () => import("#lib/test/page-cache-env.js"));
import { documentLocals, setPageCache } from "#lib/test/page-cache-env.js";
import { load } from "./+page.server";
import type { HonorGroup } from "#lib/domain/honor.js";

type HonorPageLoadResult = {
  region: string;
  query: { honorType: string | null; name: string; sortBy: "id"; sortOrder: "asc" | "desc" };
  catalogue: Promise<{
    items: HonorGroup[];
    availableHonorTypes: string[];
    loadFailed: boolean;
    pagination: {
      page: number;
      pageSize: number;
      hasNext: boolean;
      total: number | null;
      totalPages: number | null;
    };
  }>;
};

const PAGE_SIZE = 24;
const runLoad = (region: string, search = "") =>
  load({
    locals: {},
    params: { region },
    url: new URL(`http://localhost/honors/${region}${search}`)
  } as Parameters<typeof load>[0]);

const createHonorGroup = (id: number) => ({
  id,
  name: `Honor group ${id}`,
  honorType: "character",
  backgroundAssetbundleName: `honor_group_${id}`,
  frameName: `frame_${id}`,
  honors: [
    {
      id: id * 100 + 1,
      name: `Honor ${id}`,
      levels: [{ honorId: id * 100 + 1, level: 1, description: "Complete it" }]
    }
  ]
});

const createResponse = (page: number, total = PAGE_SIZE * 2) => ({
  data: {
    items: Array.from(
      { length: Math.max(0, Math.min(PAGE_SIZE, total - (page - 1) * PAGE_SIZE)) },
      (_, index) => createHonorGroup((page - 1) * PAGE_SIZE + index + 1)
    ),
    availableHonorTypes: ["character", "event"],
    pagination: {
      page,
      page_size: PAGE_SIZE,
      total,
      total_pages: Math.ceil(total / PAGE_SIZE),
      has_next: page < Math.ceil(total / PAGE_SIZE)
    }
  }
});

describe("honor catalogue page load", () => {
  beforeEach(() => {
    getHonorGroupsByRegionList.mockReset();
    getMasterApiBaseUrl.mockReset();
    getMasterApiBaseUrl.mockReturnValue("https://master-api.test");
    fetchBondsHonorViewData.mockReset();
  });

  it("loads the Bonds display data for the Kizuna category only", async () => {
    getHonorGroupsByRegionList.mockResolvedValue(createResponse(1));
    const viewData = { characterUnitIds: { "21:light_sound": 27 }, unitNames: {} };
    fetchBondsHonorViewData.mockResolvedValue(viewData);

    const regular = (await runLoad("jp", "?honor_type=event")) as unknown as {
      bondsView: Promise<unknown>;
    };
    await expect(regular.bondsView).resolves.toBeNull();
    expect(fetchBondsHonorViewData).not.toHaveBeenCalled();

    const bonds = (await runLoad("tw", "?honor_type=bonds")) as unknown as {
      bondsView: Promise<unknown>;
    };
    await expect(bonds.bondsView).resolves.toBe(viewData);
    expect(fetchBondsHonorViewData).toHaveBeenCalledWith("https://master-api.test", "tw");

    fetchBondsHonorViewData.mockRejectedValueOnce(new Error("down"));
    const failed = (await runLoad("jp", "?honor_type=bonds")) as unknown as {
      bondsView: Promise<unknown>;
    };
    await expect(failed.bondsView).resolves.toBeNull();
  });

  it("always SSR-fetches the first group page with normalized search and order state", async () => {
    getHonorGroupsByRegionList.mockResolvedValue(createResponse(1));
    const result = (await runLoad(
      "invalid",
      "?page=9&name=%20Stage%20&honor_type=%20event%20&sort_order=desc"
    )) as unknown as HonorPageLoadResult;

    expect(result.region).toBe("jp");
    expect(result.query).toEqual({
      honorType: "event",
      name: "Stage",
      sortBy: "id",
      sortOrder: "desc"
    });
    const catalogue = await result.catalogue;
    expect(catalogue.loadFailed).toBe(false);
    expect(catalogue.pagination).toMatchObject({ page: 1, hasNext: true });
    expect(catalogue.items[0]).toMatchObject({ id: 1, honors: [{ id: 101, groupId: 1 }] });
    expect(getHonorGroupsByRegionList).toHaveBeenCalledWith({
      baseUrl: "https://master-api.test/api/v1",
      path: { region: "jp" },
      query: {
        page: 1,
        page_size: PAGE_SIZE,
        honor_type: "event",
        name: "Stage",
        sort_by: "id",
        sort_order: "desc"
      }
    });
  });

  it("defaults invalid order values to ascending ID order", async () => {
    getHonorGroupsByRegionList.mockResolvedValue(createResponse(1, 0));
    const result = (await runLoad(
      "tw",
      "?sort_by=name&sort_order=sideways"
    )) as unknown as HonorPageLoadResult;

    expect(result.query).toEqual({ honorType: null, name: "", sortBy: "id", sortOrder: "asc" });
    await expect(result.catalogue).resolves.toMatchObject({
      loadFailed: false,
      pagination: { page: 1, total: 0, hasNext: false }
    });
  });

  it("keeps API-provided categories available when the selected filter is empty", async () => {
    getHonorGroupsByRegionList.mockResolvedValue(createResponse(1, 0));
    const result = (await runLoad(
      "jp",
      "?honor_type=unknown&name=missing"
    )) as unknown as HonorPageLoadResult;

    await expect(result.catalogue).resolves.toMatchObject({
      items: [],
      availableHonorTypes: ["character", "event", "bonds"],
      loadFailed: false
    });
    expect(getHonorGroupsByRegionList.mock.calls[0]?.[0].query).toMatchObject({
      honor_type: "unknown",
      name: "missing",
      sort_by: "id",
      sort_order: "asc"
    });
  });

  it("returns a retryable failed first page when the API is unavailable", async () => {
    getHonorGroupsByRegionList.mockRejectedValue(new Error("unavailable"));
    const result = (await runLoad("tw")) as unknown as HonorPageLoadResult;
    await expect(result.catalogue).resolves.toMatchObject({
      items: [],
      loadFailed: true,
      pagination: { page: 1, hasNext: false }
    });
  });
});

describe("honor catalogue page cache", () => {
  const loadLocals = async (search: string) => {
    const locals: App.Locals = documentLocals();
    await load({
      locals,
      params: { region: "jp" },
      url: new URL(`http://localhost/honors/jp${search}`)
    } as Parameters<typeof load>[0]);
    return locals;
  };

  beforeEach(() => {
    setPageCache("true");
    getHonorGroupsByRegionList.mockReset().mockResolvedValue(createResponse(1));
    getMasterApiBaseUrl.mockReturnValue("https://master-api.test");
    fetchBondsHonorViewData.mockReset();
  });
  afterEach(() => {
    setPageCache("");
  });

  it("leaves a fully loaded catalogue cacheable", async () => {
    expect((await loadLocals("?honor_type=event")).pageCache).toBeUndefined();
  });

  it("keeps a failed catalogue out of the cache", async () => {
    getHonorGroupsByRegionList.mockResolvedValue({ error: { status: 500 } });
    expect((await loadLocals("")).pageCache).toBe("skip");
  });

  it("keeps a catalogue whose type filter failed, listing only Bonds, out of the cache", async () => {
    const response = createResponse(1);
    getHonorGroupsByRegionList.mockResolvedValue({
      data: { ...response.data, availableHonorTypes: [] }
    });
    expect((await loadLocals("")).pageCache).toBe("skip");
  });

  describe("Bonds category", () => {
    beforeEach(() => {
      getBondsHonorsByRegionList.mockReset().mockResolvedValue({
        data: {
          items: [],
          pagination: { page: 1, page_size: 72, total: 0, total_pages: 0, has_next: false }
        }
      });
      fetchBondsHonorViewData.mockResolvedValue({
        characterUnitIds: { "21:light_sound": 27 },
        unitNames: { light_sound: "Leo/need" }
      });
    });

    it("leaves a fully loaded Bonds category cacheable", async () => {
      expect((await loadLocals("?honor_type=bonds")).pageCache).toBeUndefined();
    });

    it.each([
      ["its view data failed", () => fetchBondsHonorViewData.mockResolvedValue(null)],
      [
        "its view data has no unit names",
        () => fetchBondsHonorViewData.mockResolvedValue({ characterUnitIds: {}, unitNames: {} })
      ],
      [
        "its type filter failed",
        () => getHonorGroupsByRegionList.mockRejectedValue(new Error("down"))
      ]
    ])("keeps the Bonds category out of the cache when %s", async (_name, arrange) => {
      arrange();
      expect((await loadLocals("?honor_type=bonds")).pageCache).toBe("skip");
    });
  });
});
