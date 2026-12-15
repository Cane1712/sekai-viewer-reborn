// Fixture talks and blueprint fields the master API does not serve, joined from raw tables once
// per region. A missing table leaves the joined data empty, so pages show no talks and the
// filters that need it match nothing rather than failing; such an index is incomplete, is
// rebuilt after a minute, and pages read from it are reported as incomplete.
import { getMysekaiFixturesByRegionList } from "@platform/sekai-master-api-sdk";
import type { MysekaiFixture, MysekaiMaterial } from "#content/lib/domain/mysekai.js";
import { getMasterApiV1BaseUrl } from "#content/lib/server/catalogue-data.js";
import { fetchMysekaiMaterials } from "#content/lib/server/mysekai.js";
import {
  getGameCharacterOfUnit,
  type ClassicFixtureListPage,
  type ClassicFixtureListQuery,
  type MysekaiFixtureListEntry,
  type MysekaiFixtureMaterialCost,
  type MysekaiFixtureTalk
} from "#classic/mysekai-fixture-query.js";
import { fetchRawMasterTable, isRawMasterRegion, type RawMasterRegion } from "./master-db-raw";

// 24 fills whole rows at every grid width (2, 3, 4 and 6 columns).
export const CLASSIC_FIXTURE_PAGE_SIZE = 24;
// The master API's page size limit, used to read every fixture.
const FIXTURE_FETCH_PAGE_SIZE = 100;
const MAX_FIXTURE_FETCH_PAGES = 60;

const fetchFixturePage = async (
  baseUrl: string,
  region: string,
  page: number
): Promise<{ items: MysekaiFixture[]; totalPages: number }> => {
  const response = await getMysekaiFixturesByRegionList({
    baseUrl: getMasterApiV1BaseUrl(baseUrl),
    path: { region },
    query: { page, page_size: FIXTURE_FETCH_PAGE_SIZE, sort_by: "id", sort_order: "asc" }
  });
  if (response.error || !response.data) {
    throw new Error("Failed to load MySekai fixtures.");
  }
  const pagination = response.data.pagination;
  return {
    items: response.data.items ?? [],
    totalPages: pagination?.total_pages ?? (pagination?.has_next ? page + 1 : page)
  };
};

/** Every fixture of the region from the master API, in ID order. */
export const fetchAllMysekaiFixtures = async (
  baseUrl: string,
  region: string
): Promise<MysekaiFixture[]> => {
  const first = await fetchFixturePage(baseUrl, region, 1);
  const lastPage = Math.min(first.totalPages, MAX_FIXTURE_FETCH_PAGES);
  const rest = await Promise.all(
    Array.from({ length: Math.max(0, lastPage - 1) }, (_, index) =>
      fetchFixturePage(baseUrl, region, index + 2)
    )
  );
  return [...first.items, ...rest.flatMap((page) => page.items)];
};

/** Raw master tables this module reads; each is optional. */
export const MYSEKAI_RAW_TABLES = [
  "mysekaiCharacterTalks",
  "mysekaiCharacterTalkConditions",
  "mysekaiCharacterTalkConditionGroups",
  "mysekaiGameCharacterUnitGroups",
  "mysekaiBlueprints",
  "mysekaiBlueprintMysekaiMaterialCosts",
  "mysekaiFixtures"
] as const;

type RawTalk = {
  id: number;
  mysekaiCharacterTalkConditionGroupId: number;
  mysekaiGameCharacterUnitGroupId: number;
};
type RawTalkCondition = {
  id: number;
  mysekaiCharacterTalkConditionType: string;
  mysekaiCharacterTalkConditionTypeValue: number;
};
type RawTalkConditionGroup = { groupId: number; mysekaiCharacterTalkConditionId: number };
type RawCharacterUnitGroup = Record<string, unknown> & { id: number };
type RawBlueprint = {
  id: number;
  mysekaiCraftType: string;
  craftTargetId: number;
  isEnableSketch?: boolean;
  isObtainedByConvert?: boolean;
};
type RawMaterialCost = { mysekaiBlueprintId: number; mysekaiMaterialId: number; quantity?: number };
type RawFixture = { id: number; isAssembled?: boolean; isDisassembled?: boolean };

const isNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

/** The game character unit IDs of one `mysekaiGameCharacterUnitGroups` row, in column order. */
export const getCharacterUnitIds = (group: RawCharacterUnitGroup | undefined): number[] =>
  group
    ? Object.keys(group)
        .filter((key) => key.startsWith("gameCharacterUnitId"))
        .sort((a, b) => Number(a.slice(19)) - Number(b.slice(19)))
        .map((key) => group[key])
        .filter((value): value is number => isNumber(value) && value > 0)
    : [];

/**
 * Talks per fixture: a condition of type `mysekai_fixture_id` names the
 * fixture, the condition groups holding that condition, and the talks of those groups, each with
 * the characters of its character unit group. Talks are in ID order.
 */
export const joinFixtureTalks = (tables: {
  talks: readonly RawTalk[];
  conditions: readonly RawTalkCondition[];
  conditionGroups: readonly RawTalkConditionGroup[];
  characterGroups: readonly RawCharacterUnitGroup[];
}): Map<number, MysekaiFixtureTalk[]> => {
  const fixtureByCondition = new Map<number, number>();
  for (const condition of tables.conditions) {
    if (condition.mysekaiCharacterTalkConditionType === "mysekai_fixture_id") {
      fixtureByCondition.set(condition.id, condition.mysekaiCharacterTalkConditionTypeValue);
    }
  }
  const fixturesByGroup = new Map<number, number[]>();
  for (const entry of tables.conditionGroups) {
    const fixtureId = fixtureByCondition.get(entry.mysekaiCharacterTalkConditionId);
    if (fixtureId === undefined) continue;
    const fixtures = fixturesByGroup.get(entry.groupId) ?? [];
    if (!fixtures.includes(fixtureId)) fixtures.push(fixtureId);
    fixturesByGroup.set(entry.groupId, fixtures);
  }
  const characterGroups = new Map(tables.characterGroups.map((group) => [group.id, group]));
  const talksByFixture = new Map<number, MysekaiFixtureTalk[]>();
  const sorted = [...tables.talks].sort((a, b) => a.id - b.id);
  for (const talk of sorted) {
    const fixtures = fixturesByGroup.get(talk.mysekaiCharacterTalkConditionGroupId);
    if (!fixtures) continue;
    const characterUnitIds = getCharacterUnitIds(
      characterGroups.get(talk.mysekaiGameCharacterUnitGroupId)
    );
    for (const fixtureId of fixtures) {
      const talks = talksByFixture.get(fixtureId) ?? [];
      talks.push({ id: talk.id, characterUnitIds });
      talksByFixture.set(fixtureId, talks);
    }
  }
  return talksByFixture;
};

/**
 * A cached value per region, rebuilt in the background once stale (the old one serves
 * meanwhile). An incomplete build is retried after a minute and does not replace a complete
 * value.
 */
const createRegionCache = <T>(
  build: (region: RawMasterRegion) => Promise<T>,
  ttlMs: number,
  isComplete: (value: T) => boolean
) => {
  const entries = new Map<RawMasterRegion, { value: T; expiresAt: number }>();
  const pending = new Map<RawMasterRegion, Promise<T>>();
  const rebuild = (region: RawMasterRegion): Promise<T> => {
    const running = pending.get(region);
    if (running) return running;
    const request = build(region)
      .then((value) => {
        const previous = entries.get(region)?.value;
        const kept =
          !isComplete(value) && previous !== undefined && isComplete(previous) ? previous : value;
        entries.set(region, {
          value: kept,
          expiresAt: Date.now() + (kept === value && isComplete(value) ? ttlMs : 60_000)
        });
        return kept;
      })
      .finally(() => pending.delete(region));
    pending.set(region, request);
    return request;
  };
  return {
    get: (region: RawMasterRegion): Promise<T> => {
      const entry = entries.get(region);
      if (!entry) return rebuild(region);
      if (entry.expiresAt <= Date.now()) void rebuild(region).catch(() => undefined);
      return Promise.resolve(entry.value);
    },
    clear: () => {
      entries.clear();
      pending.clear();
    }
  };
};

const CACHE_TTL_MS = 60 * 60 * 1000;

type TalkIndex = { talksByFixture: Map<number, MysekaiFixtureTalk[]>; complete: boolean };

const buildTalkIndex = async (region: RawMasterRegion): Promise<TalkIndex> => {
  const [talks, conditions, conditionGroups, characterGroups] = await Promise.all([
    fetchRawMasterTable<RawTalk>(region, "mysekaiCharacterTalks"),
    fetchRawMasterTable<RawTalkCondition>(region, "mysekaiCharacterTalkConditions"),
    fetchRawMasterTable<RawTalkConditionGroup>(region, "mysekaiCharacterTalkConditionGroups"),
    fetchRawMasterTable<RawCharacterUnitGroup>(region, "mysekaiGameCharacterUnitGroups")
  ]);
  return {
    talksByFixture: joinFixtureTalks({
      talks: talks ?? [],
      conditions: conditions ?? [],
      conditionGroups: conditionGroups ?? [],
      characterGroups: characterGroups ?? []
    }),
    complete: Boolean(talks && conditions && conditionGroups && characterGroups)
  };
};

const talkCache = createRegionCache(buildTalkIndex, CACHE_TTL_MS, (index) => index.complete);

/**
 * The character talks of one fixture, in ID order; empty when the region has no talk data.
 * `onIncomplete` is called when a talk table could not be read.
 */
export const getMysekaiFixtureTalks = async (
  region: string,
  fixtureId: number,
  onIncomplete: () => void = () => {}
): Promise<MysekaiFixtureTalk[]> => {
  if (!isRawMasterRegion(region)) return [];
  const index = await talkCache.get(region);
  if (!index.complete) onIncomplete();
  return index.talksByFixture.get(fixtureId) ?? [];
};

/** One fixture of the list with the fields the list filters on. */
export type MysekaiFixtureIndexEntry = {
  entry: MysekaiFixtureListEntry;
  /** Lowercased name and reading. */
  search: string;
  sketch: boolean;
  convert: boolean;
  assembled: boolean | null;
  disassembled: boolean | null;
  /** Game characters (1 to 26) who talk at the fixture. */
  characters: Set<number>;
};

type FixtureIndex = { entries: MysekaiFixtureIndexEntry[]; complete: boolean };

/** Joins the API's fixtures with the raw blueprint, cost, fixture and talk tables. */
export const joinFixtureIndex = (data: {
  fixtures: readonly MysekaiFixture[];
  materials: readonly MysekaiMaterial[];
  blueprints: readonly RawBlueprint[];
  materialCosts: readonly RawMaterialCost[];
  rawFixtures: readonly RawFixture[];
  talksByFixture: ReadonlyMap<number, readonly MysekaiFixtureTalk[]>;
}): MysekaiFixtureIndexEntry[] => {
  const blueprintByFixture = new Map<number, RawBlueprint>();
  for (const blueprint of data.blueprints) {
    if (blueprint.mysekaiCraftType === "mysekai_fixture") {
      blueprintByFixture.set(blueprint.craftTargetId, blueprint);
    }
  }
  const materialById = new Map(data.materials.map((material) => [material.id, material]));
  const costsByBlueprint = new Map<number, MysekaiFixtureMaterialCost[]>();
  for (const cost of data.materialCosts) {
    const material = materialById.get(cost.mysekaiMaterialId);
    const costs = costsByBlueprint.get(cost.mysekaiBlueprintId) ?? [];
    costs.push({
      materialId: cost.mysekaiMaterialId,
      quantity: cost.quantity ?? 1,
      name: material?.name ?? null,
      iconAssetbundleName: material?.iconAssetbundleName ?? null
    });
    costsByBlueprint.set(cost.mysekaiBlueprintId, costs);
  }
  const rawById = new Map(data.rawFixtures.map((fixture) => [fixture.id, fixture]));

  return data.fixtures.map((fixture) => {
    const blueprint = blueprintByFixture.get(fixture.id);
    const raw = rawById.get(fixture.id);
    const characters = new Set<number>();
    for (const talk of data.talksByFixture.get(fixture.id) ?? []) {
      for (const unitId of talk.characterUnitIds) characters.add(getGameCharacterOfUnit(unitId));
    }
    return {
      entry: {
        ...fixture,
        materialCosts: blueprint ? (costsByBlueprint.get(blueprint.id) ?? []) : []
      },
      search: `${fixture.name} ${fixture.pronunciation ?? ""}`.toLowerCase(),
      sketch: blueprint?.isEnableSketch === true,
      convert: blueprint?.isObtainedByConvert === true,
      assembled: typeof raw?.isAssembled === "boolean" ? raw.isAssembled : null,
      disassembled: typeof raw?.isDisassembled === "boolean" ? raw.isDisassembled : null,
      characters
    };
  });
};

const nameCollator = new Intl.Collator(undefined, { numeric: true });

/** The filter and sort over the whole list. */
export const filterFixtureIndex = (
  entries: readonly MysekaiFixtureIndexEntry[],
  query: ClassicFixtureListQuery
): MysekaiFixtureIndexEntry[] => {
  const search = query.name.toLowerCase();
  const matches = entries.filter(
    (item) =>
      (search === "" || item.search.includes(search)) &&
      (query.mainGenreId === null || item.entry.mysekaiFixtureMainGenreId === query.mainGenreId) &&
      (query.subGenreId === null || item.entry.mysekaiFixtureSubGenreId === query.subGenreId) &&
      query.tagIds.every((tagId) => item.entry.tagIds.includes(tagId)) &&
      (query.characterIds.length === 0 ||
        query.characterIds.some((characterId) => item.characters.has(characterId))) &&
      (query.sketch === null || item.sketch === query.sketch) &&
      (query.convert === null || item.convert === query.convert) &&
      (query.assembled === null || item.assembled === query.assembled) &&
      (query.disassembled === null || item.disassembled === query.disassembled)
  );
  const direction = query.sortOrder === "asc" ? 1 : -1;
  return matches.sort((a, b) => {
    const compare =
      query.sortBy === "name"
        ? nameCollator.compare(a.entry.name, b.entry.name) || a.entry.id - b.entry.id
        : a.entry.id - b.entry.id;
    return compare * direction;
  });
};

const buildFixtureIndex =
  (baseUrl: string) =>
  async (region: RawMasterRegion): Promise<FixtureIndex> => {
    const [fixtures, materials, talks, blueprints, materialCosts, rawFixtures] = await Promise.all([
      fetchAllMysekaiFixtures(baseUrl, region),
      fetchMysekaiMaterials(baseUrl, region).catch(() => null),
      talkCache.get(region),
      fetchRawMasterTable<RawBlueprint>(region, "mysekaiBlueprints"),
      fetchRawMasterTable<RawMaterialCost>(region, "mysekaiBlueprintMysekaiMaterialCosts"),
      fetchRawMasterTable<RawFixture>(region, "mysekaiFixtures")
    ]);
    return {
      entries: joinFixtureIndex({
        fixtures,
        materials: materials ?? [],
        blueprints: blueprints ?? [],
        materialCosts: materialCosts ?? [],
        rawFixtures: rawFixtures ?? [],
        talksByFixture: talks.talksByFixture
      }),
      complete: talks.complete && Boolean(materials && blueprints && materialCosts && rawFixtures)
    };
  };

const fixtureCaches = new Map<string, ReturnType<typeof createRegionCache<FixtureIndex>>>();

const getFixtureIndex = (baseUrl: string, region: RawMasterRegion): Promise<FixtureIndex> => {
  let cache = fixtureCaches.get(baseUrl);
  if (!cache) {
    cache = createRegionCache(buildFixtureIndex(baseUrl), CACHE_TTL_MS, (index) => index.complete);
    fixtureCaches.set(baseUrl, cache);
  }
  return cache.get(region);
};

/**
 * One page of the fixture list for the list's filters and order. `onIncomplete` is called when
 * the page comes from an incomplete index (a raw table or the materials were out of reach).
 */
export const fetchMysekaiFixtureListPage = async (
  baseUrl: string,
  region: string,
  query: ClassicFixtureListQuery,
  page = 1,
  onIncomplete: () => void = () => {}
): Promise<ClassicFixtureListPage> => {
  if (!isRawMasterRegion(region)) throw new Error(`Unsupported region: ${region}`);
  const index = await getFixtureIndex(baseUrl, region);
  if (!index.complete) onIncomplete();
  const matches = filterFixtureIndex(index.entries, query);
  const pageSize = CLASSIC_FIXTURE_PAGE_SIZE;
  const start = (page - 1) * pageSize;
  return {
    items: matches.slice(start, start + pageSize).map((item) => item.entry),
    pagination: {
      page,
      pageSize,
      total: matches.length,
      hasNext: start + pageSize < matches.length
    }
  };
};
