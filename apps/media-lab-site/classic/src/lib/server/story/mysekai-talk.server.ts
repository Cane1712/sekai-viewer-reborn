// MySekai talk loaders. The joins run on the server, the joined index is cached per region and a
// page receives only the talks it shows.
import { PUBLIC_CONTENT_SITE_BASE_URL } from "$app/env/public";
import { crossSiteHref, withBase } from "#classic/paths.js";
import type { StoryRouteRegion } from "#lib/live2d/story-route.js";
import { fetchRawMasterTable, type RawMasterRegion } from "#classic/server/master-db-raw.js";
import { localCharacterAvatarUrl } from "#lib/story/character-avatar.js";
import { readerHref, selectorHref } from "#classic/story/classic-story.js";
import { fetchStoryCollection } from "#lib/story/master-data-client.server.js";
import {
  buildMysekaiTalkIndex,
  filterMysekaiTalks,
  isMysekaiFixtureFilter,
  isVirtualSingerCharacter,
  MYSEKAI_TALKS_PER_PAGE,
  mysekaiChibiPath,
  mysekaiFixtureFilters,
  mysekaiPageNumbers,
  mysekaiVoicePaths,
  parseMysekaiScript,
  type MysekaiFixtureEntry,
  type MysekaiScript,
  type MysekaiTalkCard,
  type MysekaiTalkEntry,
  type MysekaiTalkFilters,
  type MysekaiTalkIndex,
  type MysekaiTalkReaderView,
  type MysekaiTalkSelectorView,
  type RawGameCharacterUnit,
  type RawMysekaiCharacterUnitGroup,
  type RawMysekaiFixture,
  type RawMysekaiTalk,
  type RawMysekaiTalkCondition,
  type RawMysekaiTalkConditionGroup
} from "#classic/story/mysekai-talk.js";
import type { StoryGameCharacter, StoryUnitProfile } from "#lib/story/story-identity.js";
import { getStoryAssetBase, getStoryFetchBase } from "#lib/story/story-resolver.server.js";
import { createStoryRegionAssetUrls } from "#lib/story/story-urls.js";

export const MYSEKAI_TALK_TABLES = [
  "mysekaiCharacterTalks",
  "mysekaiGameCharacterUnitGroups",
  "mysekaiCharacterTalkConditions",
  "mysekaiCharacterTalkConditionGroups",
  "mysekaiFixtures",
  "gameCharacterUnits"
] as const;

/** MySekai scripts, voices and thumbnails exist only on the JP asset server. */
const MYSEKAI_ASSET_REGION: StoryRouteRegion = "jp";

const pageAssetUrl = (path: string): string =>
  createStoryRegionAssetUrls(getStoryAssetBase, MYSEKAI_ASSET_REGION).region(path);

type IndexCacheEntry = { sources: readonly unknown[]; index: MysekaiTalkIndex };
const indexCache = new Map<StoryRouteRegion, IndexCacheEntry>();

/**
 * `null` when the region has no talk tables or the source is down. The join is rebuilt only when
 * one of the cached raw tables was fetched again.
 */
export const loadMysekaiTalkIndex = async (
  region: StoryRouteRegion,
  options: { fetch?: typeof fetch } = {}
): Promise<MysekaiTalkIndex | null> => {
  const rawRegion = region as RawMasterRegion;
  const fetchOptions = options.fetch ? { fetch: options.fetch } : {};
  const sources = await Promise.all(
    MYSEKAI_TALK_TABLES.map((table) => fetchRawMasterTable(rawRegion, table, fetchOptions))
  );
  const [talks, characterUnitGroups, conditions, conditionGroups, fixtures, gameCharacterUnits] =
    sources;
  if (!talks || !characterUnitGroups) return null;

  const cached = indexCache.get(region);
  if (cached && cached.sources.every((source, index) => source === sources[index])) {
    return cached.index;
  }
  const index = buildMysekaiTalkIndex({
    talks: talks as unknown as RawMysekaiTalk[],
    characterUnitGroups: characterUnitGroups as unknown as RawMysekaiCharacterUnitGroup[],
    conditions: conditions as unknown as RawMysekaiTalkCondition[] | null,
    conditionGroups: conditionGroups as unknown as RawMysekaiTalkConditionGroup[] | null,
    fixtures: fixtures as unknown as RawMysekaiFixture[] | null,
    gameCharacterUnits: gameCharacterUnits as unknown as RawGameCharacterUnit[] | null
  });
  indexCache.set(region, { sources, index });
  return index;
};

const SCRIPT_CACHE_LIMIT = 400;
const scriptCache = new Map<string, MysekaiScript>();

/** One talk's parsed script from the JP asset server, or `null` when it cannot be read. */
export const loadMysekaiScript = async (
  talk: Pick<MysekaiTalkEntry, "assetbundleName" | "lua">,
  options: { fetch: typeof fetch; origin?: string }
): Promise<MysekaiScript | null> => {
  const path = `${talk.assetbundleName}/${talk.lua}.lua.txt`;
  const fetchBase = getStoryFetchBase(options.origin);
  // A relative asset base is fetched through the request origin, which comes from the Host
  // header: never share such scripts across requests.
  const useCache = fetchBase === getStoryFetchBase();
  const cached = useCache ? scriptCache.get(path) : undefined;
  if (cached) return cached;
  const url = createStoryRegionAssetUrls(() => fetchBase, MYSEKAI_ASSET_REGION).region(path);
  try {
    const response = await options.fetch(url);
    if (!response.ok) return null;
    const script = parseMysekaiScript(await response.text());
    if (!useCache) return script;
    if (scriptCache.size >= SCRIPT_CACHE_LIMIT) {
      const oldest = scriptCache.keys().next().value;
      if (oldest !== undefined) scriptCache.delete(oldest);
    }
    scriptCache.set(path, script);
    return script;
  } catch {
    return null;
  }
};

/** Test hook. */
export const clearMysekaiTalkCaches = (): void => {
  indexCache.clear();
  scriptCache.clear();
};

const fixtureView = (region: StoryRouteRegion, fixture: MysekaiFixtureEntry | undefined) => {
  if (!fixture) return undefined;
  return {
    id: fixture.id,
    name: fixture.name,
    thumbnailUrl: pageAssetUrl(fixture.thumbnailPath),
    href: crossSiteHref(PUBLIC_CONTENT_SITE_BASE_URL, `/mysekai/fixture/${region}/${fixture.id}`)
  };
};

const characterName = (character: StoryGameCharacter | undefined, id: number): string =>
  [character?.firstName, character?.givenName].filter(Boolean).join(" ").trim() || `#${id}`;

const fetchCharactersOrEmpty = async (
  region: StoryRouteRegion,
  fetchFn: typeof fetch
): Promise<StoryGameCharacter[]> => {
  try {
    return await fetchStoryCollection<StoryGameCharacter[]>(region, "gameCharacters", {
      fetch: fetchFn
    });
  } catch {
    return [];
  }
};

const unitLogoUrl = (unit: string): string | null =>
  ["idol", "light_sound", "piapro", "school_refusal", "street", "theme_park"].includes(unit)
    ? withBase(`/logos/logo_${unit}.png`)
    : null;

const positiveInts = (values: string[]): number[] => {
  const result: number[] = [];
  for (const value of values) {
    for (const piece of value.split(",")) {
      const id = Number(piece);
      if (Number.isSafeInteger(id) && id > 0 && !result.includes(id)) result.push(id);
    }
  }
  return result;
};

/** Selector filters from the query string (`chara`, `unit`, `fixture`, `page`). */
export const readMysekaiTalkQuery = (url: URL): MysekaiTalkFilters & { page: number } => {
  const fixture = url.searchParams.get("fixture") ?? "all";
  const page = Number(url.searchParams.get("page") ?? "1");
  return {
    characters: positiveInts(url.searchParams.getAll("chara")).filter((id) => id <= 26),
    units: url.searchParams
      .getAll("unit")
      .flatMap((value) => value.split(","))
      .filter((unit) => unit.length > 0 && unit.length <= 32),
    fixture: isMysekaiFixtureFilter(fixture) ? fixture : "all",
    page: Number.isSafeInteger(page) && page > 0 ? page : 1
  };
};

const selectorQueryHref = (
  filters: MysekaiTalkFilters & { page?: number },
  region: string | null
): string => {
  const params = new URLSearchParams();
  if (region) params.set("region", region);
  if (filters.characters.length > 0) params.set("chara", filters.characters.join(","));
  const keepUnits = filters.characters.some(isVirtualSingerCharacter);
  if (keepUnits && filters.units.length > 0) params.set("unit", filters.units.join(","));
  if (filters.fixture !== "all") params.set("fixture", filters.fixture);
  if (filters.page && filters.page > 1) params.set("page", String(filters.page));
  const query = params.toString();
  return `${selectorHref("text", "mysekaiTalk")}${query ? `?${query}` : ""}`;
};

const toggle = <T>(values: readonly T[], value: T): T[] =>
  values.includes(value) ? values.filter((entry) => entry !== value) : [...values, value];

/** The talk list level: filters, page links and the talk cards of one page. */
export const loadMysekaiTalkSelector = async (options: {
  region: StoryRouteRegion;
  url: URL;
  fetch: typeof fetch;
}): Promise<MysekaiTalkSelectorView> => {
  const { region, url } = options;
  const queryRegion = url.searchParams.get("region");
  const query = readMysekaiTalkQuery(url);
  const filters: MysekaiTalkFilters = {
    characters: query.characters,
    units: query.units,
    fixture: query.fixture
  };

  const [index, characters, profiles] = await Promise.all([
    loadMysekaiTalkIndex(region, { fetch: options.fetch }),
    fetchCharactersOrEmpty(region, options.fetch),
    fetchStoryCollection<StoryUnitProfile[]>(region, "unitProfiles", {
      fetch: options.fetch
    }).catch(() => [] as StoryUnitProfile[])
  ]);

  const characterIds = characters.length
    ? characters.map((character) => character.id).filter((id) => id <= 26)
    : Array.from({ length: 26 }, (_, i) => i + 1);
  const showUnitFilter = filters.characters.some(isVirtualSingerCharacter);
  const unitList = profiles.length
    ? profiles
        .slice()
        .sort((a, b) => (a.seq ?? 0) - (b.seq ?? 0))
        .map((profile) => ({ unit: profile.unit, name: profile.unitName }))
    : ["light_sound", "idol", "street", "theme_park", "school_refusal", "piapro"].map((unit) => ({
        unit,
        name: unit
      }));

  const matches = index ? filterMysekaiTalks(index.talks, filters) : [];
  const totalPages = Math.max(1, Math.ceil(matches.length / MYSEKAI_TALKS_PER_PAGE));
  const page = Math.min(query.page, totalPages);
  const pageTalks = matches.slice(
    (page - 1) * MYSEKAI_TALKS_PER_PAGE,
    page * MYSEKAI_TALKS_PER_PAGE
  );
  const scripts = await Promise.all(
    pageTalks.map((talk) => loadMysekaiScript(talk, { fetch: options.fetch, origin: url.origin }))
  );
  const nameOf = (characterId: number) =>
    characterName(
      characters.find((row) => row.id === characterId),
      characterId
    );

  const talks: MysekaiTalkCard[] = pageTalks.map((talk, i) => ({
    id: talk.id,
    href: readerHref("text", region, "mysekai-talk", String(talk.id)),
    chibis: talk.unitIds.map((unitId, j) => {
      const path = mysekaiChibiPath(unitId);
      return {
        unitId,
        name: nameOf(talk.characterIds[j] ?? unitId),
        url: path ? withBase(`/${path}`) : null
      };
    }),
    firstText: scripts[i]?.lines[0]?.text.split("\n").join(" "),
    fixture: fixtureView(
      region,
      talk.fixtureId === undefined ? undefined : index?.fixtures.get(talk.fixtureId)
    )
  }));

  return {
    available: index !== null,
    characters: characterIds.map((id) => ({
      id,
      name: nameOf(id),
      avatarUrl: localCharacterAvatarUrl(id),
      href: selectorQueryHref(
        { ...filters, characters: toggle(filters.characters, id) },
        queryRegion
      ),
      selected: filters.characters.includes(id)
    })),
    showUnitFilter,
    units: unitList.map(({ unit, name }) => ({
      unit,
      name,
      logoUrl: unitLogoUrl(unit),
      href: selectorQueryHref({ ...filters, units: toggle(filters.units, unit) }, queryRegion),
      selected: filters.units.includes(unit)
    })),
    unitSelectAllHref: selectorQueryHref(
      { ...filters, units: unitList.map(({ unit }) => unit) },
      queryRegion
    ),
    unitClearHref: selectorQueryHref({ ...filters, units: [] }, queryRegion),
    clearHref: selectorQueryHref({ ...filters, characters: [], units: [] }, queryRegion),
    fixtureFilters: mysekaiFixtureFilters.map((value) => ({
      value,
      href: selectorQueryHref({ ...filters, fixture: value }, queryRegion),
      selected: filters.fixture === value
    })),
    page,
    pages:
      totalPages > 1
        ? mysekaiPageNumbers(page, totalPages).map((number) => ({
            page: number,
            href:
              number === null ? null : selectorQueryHref({ ...filters, page: number }, queryRegion)
          }))
        : [],
    talks
  };
};

export type MysekaiTalkReaderResult =
  | { status: "ok"; talk: MysekaiTalkReaderView }
  | { status: "unavailable" }
  | { status: "not-found" }
  | { status: "load-error" };

/** One talk for the text reader: fixture header and one card per line. */
export const loadMysekaiTalkReader = async (options: {
  region: StoryRouteRegion;
  talkId: number;
  fetch: typeof fetch;
  origin?: string;
}): Promise<MysekaiTalkReaderResult> => {
  const index = await loadMysekaiTalkIndex(options.region, { fetch: options.fetch });
  if (!index) return { status: "unavailable" };
  const talk = index.byId.get(options.talkId);
  if (!talk) return { status: "not-found" };

  const [script, jpCharacters] = await Promise.all([
    loadMysekaiScript(talk, { fetch: options.fetch, origin: options.origin }),
    // Script labels are Japanese given names, whatever the region.
    fetchCharactersOrEmpty(MYSEKAI_ASSET_REGION, options.fetch)
  ]);
  if (!script) return { status: "load-error" };

  const lines = script.lines.map((line) => {
    const character = line.label
      ? jpCharacters.find((row) => row.givenName === line.label)
      : undefined;
    const unitId = character
      ? (talk.unitIds.find((_, i) => talk.characterIds[i] === character.id) ?? 0)
      : 0;
    const speakerUnit = index.characterUnits.get(unitId || 27)?.unit;
    const chibiPath = mysekaiChibiPath(unitId);
    return {
      unitId,
      chibiUrl: chibiPath ? withBase(`/${chibiPath}`) : null,
      name: line.label ?? line.voiceCharacter,
      text: line.text,
      voiceUrls: mysekaiVoicePaths(line.voiceFile, script.scenarioId, speakerUnit).map(pageAssetUrl)
    };
  });

  return {
    status: "ok",
    talk: {
      id: talk.id,
      fixture: fixtureView(
        options.region,
        talk.fixtureId === undefined ? undefined : index.fixtures.get(talk.fixtureId)
      ),
      lines
    }
  };
};
