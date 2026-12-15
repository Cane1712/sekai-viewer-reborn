import { beforeEach, describe, expect, it, vi } from "vitest";
import type { MysekaiFixture } from "#content/lib/domain/mysekai.js";
import { DEFAULT_CLASSIC_FIXTURE_LIST_QUERY } from "#classic/mysekai-fixture-query.js";

const sdk = vi.hoisted(() => ({ getMysekaiFixturesByRegionList: vi.fn() }));
vi.mock("@platform/sekai-master-api-sdk", () => sdk);
const raw = vi.hoisted(() => ({ fetchRawMasterTable: vi.fn() }));
vi.mock("./master-db-raw", () => ({
  fetchRawMasterTable: raw.fetchRawMasterTable,
  isRawMasterRegion: (region: string) => ["jp", "en"].includes(region)
}));
const { fetchMysekaiMaterials } = vi.hoisted(() => ({ fetchMysekaiMaterials: vi.fn() }));
vi.mock("#content/lib/server/mysekai.js", () => ({ fetchMysekaiMaterials }));

const {
  fetchAllMysekaiFixtures,
  filterFixtureIndex,
  getCharacterUnitIds,
  joinFixtureIndex,
  joinFixtureTalks
} = await import("./mysekai-fixture-index");

beforeEach(() => {
  vi.resetAllMocks();
});

const fixture = (id: number, name: string, extra: Partial<MysekaiFixture> = {}): MysekaiFixture =>
  ({ id, name, tagIds: [], ...extra }) as MysekaiFixture;

describe("fetchAllMysekaiFixtures", () => {
  it("reads every page of fixtures in ID order and throws on failure", async () => {
    sdk.getMysekaiFixturesByRegionList
      .mockResolvedValueOnce({
        data: {
          items: [fixture(1, "Table")],
          pagination: { page: 1, page_size: 100, total: 3, total_pages: 3, has_next: true }
        }
      })
      .mockResolvedValueOnce({ data: { items: [fixture(2, "Chair")] } })
      .mockResolvedValueOnce({ data: { items: [fixture(3, "Lamp")] } });

    const fixtures = await fetchAllMysekaiFixtures("https://api.example.test/", "jp");

    expect(fixtures.map((item) => item.id)).toEqual([1, 2, 3]);
    expect(sdk.getMysekaiFixturesByRegionList).toHaveBeenCalledTimes(3);
    expect(sdk.getMysekaiFixturesByRegionList.mock.calls[0]![0]).toMatchObject({
      path: { region: "jp" },
      query: { page: 1, page_size: 100, sort_by: "id", sort_order: "asc" }
    });

    sdk.getMysekaiFixturesByRegionList.mockResolvedValueOnce({ error: { code: "x" } });
    await expect(fetchAllMysekaiFixtures("https://api.example.test", "jp")).rejects.toThrow();
  });
});

describe("fixture talk and blueprint joins", () => {
  it("reads the character unit columns of a group in order", () => {
    expect(
      getCharacterUnitIds({ id: 1, gameCharacterUnitId2: 30, gameCharacterUnitId1: 3, other: 9 })
    ).toEqual([3, 30]);
    expect(getCharacterUnitIds(undefined)).toEqual([]);
  });

  it("joins talks to the fixtures their conditions name", () => {
    const talks = joinFixtureTalks({
      talks: [
        { id: 20, mysekaiCharacterTalkConditionGroupId: 5, mysekaiGameCharacterUnitGroupId: 2 },
        { id: 10, mysekaiCharacterTalkConditionGroupId: 5, mysekaiGameCharacterUnitGroupId: 1 }
      ],
      conditions: [
        {
          id: 100,
          mysekaiCharacterTalkConditionType: "mysekai_fixture_id",
          mysekaiCharacterTalkConditionTypeValue: 7
        },
        {
          id: 101,
          mysekaiCharacterTalkConditionType: "weather",
          mysekaiCharacterTalkConditionTypeValue: 1
        }
      ],
      conditionGroups: [
        { groupId: 5, mysekaiCharacterTalkConditionId: 100 },
        { groupId: 5, mysekaiCharacterTalkConditionId: 101 }
      ],
      characterGroups: [
        { id: 1, gameCharacterUnitId1: 1 },
        { id: 2, gameCharacterUnitId1: 2, gameCharacterUnitId2: 27 }
      ]
    });
    expect(talks.get(7)).toEqual([
      { id: 10, characterUnitIds: [1] },
      { id: 20, characterUnitIds: [2, 27] }
    ]);
  });

  it("filters and sorts the joined list as classic does", () => {
    const entries = joinFixtureIndex({
      fixtures: [
        fixture(1, "Bench", { tagIds: [5], mysekaiFixtureMainGenreId: 2 }),
        fixture(2, "Armchair", { tagIds: [5, 6], mysekaiFixtureMainGenreId: 2 }),
        fixture(3, "Lamp", { tagIds: [], mysekaiFixtureMainGenreId: 3 })
      ],
      materials: [],
      blueprints: [
        { id: 50, mysekaiCraftType: "mysekai_fixture", craftTargetId: 2, isEnableSketch: true }
      ],
      materialCosts: [{ mysekaiBlueprintId: 50, mysekaiMaterialId: 9, quantity: 3 }],
      rawFixtures: [{ id: 3, isAssembled: true }],
      talksByFixture: new Map([[1, [{ id: 1, characterUnitIds: [32] }]]])
    });

    expect(entries[1]!.entry.materialCosts).toEqual([
      { materialId: 9, quantity: 3, name: null, iconAssetbundleName: null }
    ]);
    const ids = (query: Partial<typeof DEFAULT_CLASSIC_FIXTURE_LIST_QUERY>) =>
      filterFixtureIndex(entries, { ...DEFAULT_CLASSIC_FIXTURE_LIST_QUERY, ...query }).map(
        (item) => item.entry.id
      );

    expect(ids({})).toEqual([3, 2, 1]);
    expect(ids({ sortBy: "name", sortOrder: "asc" })).toEqual([2, 1, 3]);
    expect(ids({ tagIds: [5, 6] })).toEqual([2]);
    // Unit 32 is a Virtual Singer variant that folds onto character 22.
    expect(ids({ characterIds: [22] })).toEqual([1]);
    expect(ids({ sketch: true })).toEqual([2]);
    expect(ids({ sketch: false })).toEqual([3, 1]);
    expect(ids({ assembled: true })).toEqual([3]);
    expect(ids({ mainGenreId: 2, name: "arm" })).toEqual([2]);
  });
});

describe("fixture list pages and the completeness of the index", () => {
  const HOUR_MS = 60 * 60 * 1000;
  let missing: Set<string>;

  beforeEach(() => {
    vi.resetModules();
    missing = new Set();
    sdk.getMysekaiFixturesByRegionList.mockResolvedValue({
      data: { items: [fixture(1, "Table")], pagination: { total_pages: 1 } }
    });
    fetchMysekaiMaterials.mockResolvedValue([]);
    raw.fetchRawMasterTable.mockImplementation(async (_region: string, table: string) =>
      missing.has(table) ? null : []
    );
  });

  const readPage = async (module: typeof import("./mysekai-fixture-index")) => {
    const onIncomplete = vi.fn();
    const page = await module.fetchMysekaiFixtureListPage(
      "https://api.example.test",
      "jp",
      DEFAULT_CLASSIC_FIXTURE_LIST_QUERY,
      1,
      onIncomplete
    );
    return { ids: page.items.map((item) => item.id), incomplete: onIncomplete.mock.calls.length };
  };

  it("reports a page read from an index a table or the materials are missing from", async () => {
    expect(await readPage(await import("./mysekai-fixture-index"))).toEqual({
      ids: [1],
      incomplete: 0
    });

    vi.resetModules();
    missing.add("mysekaiCharacterTalks");
    expect((await readPage(await import("./mysekai-fixture-index"))).incomplete).toBe(1);

    vi.resetModules();
    missing.clear();
    fetchMysekaiMaterials.mockRejectedValue(new Error("down"));
    expect((await readPage(await import("./mysekai-fixture-index"))).incomplete).toBe(1);
  });

  it("reports a fixture's talks read from an incomplete talk index", async () => {
    missing.add("mysekaiCharacterTalkConditions");
    const { getMysekaiFixtureTalks } = await import("./mysekai-fixture-index");
    const onIncomplete = vi.fn();

    await expect(getMysekaiFixtureTalks("jp", 1, onIncomplete)).resolves.toEqual([]);
    expect(onIncomplete).toHaveBeenCalledOnce();
  });

  it("keeps serving the complete index when a refresh finds a table missing", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    try {
      const module = await import("./mysekai-fixture-index");
      await readPage(module);

      vi.setSystemTime(Date.now() + 2 * HOUR_MS);
      missing.add("mysekaiBlueprints");
      // The stale index answers while the refresh runs in the background.
      expect((await readPage(module)).incomplete).toBe(0);
      await vi.waitFor(() => expect(raw.fetchRawMasterTable).toHaveBeenCalledTimes(14));
      await new Promise((resolve) => setImmediate(resolve));

      expect((await readPage(module)).incomplete).toBe(0);
    } finally {
      vi.useRealTimers();
    }
  });
});
