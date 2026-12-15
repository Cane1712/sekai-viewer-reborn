// The master API serves card parameters one card at a time and has no skills table, so the team
// builder reads the raw master tables. `cards` is tens of megabytes, so it is reduced once per
// region and only the reduction is cached.

import { createSwrCache } from "@platform/ui-classic/server/swr-cache";
import type { TrackerSupportedRegion } from "#tools/lib/regions.js";
import type {
  TeamBuilderCardDetail,
  TeamBuilderEventData,
  TeamBuilderIndex,
  TeamBuilderIndexCard,
  TeamBuilderIndexCharacter,
  TeamBuilderIndexSkill
} from "#classic/team-builder/types.js";

const RAW_MASTER_BASE_URL = "https://sekai-world.github.io";
const repositoryByRegion: Record<TrackerSupportedRegion, string> = {
  jp: "sekai-master-db-diff",
  en: "sekai-master-db-en-diff",
  tw: "sekai-master-db-tc-diff",
  kr: "sekai-master-db-kr-diff"
};

const CACHE_TTL_MS = 60 * 60 * 1000;
const FAILURE_TTL_MS = 60 * 1000;
const FETCH_TIMEOUT_MS = 30_000;
/** Most cards one details request may ask for (a team, plus room for a saved list). */
export const MAX_DETAIL_IDS = 25;

export type RawTableFetcher = (region: TrackerSupportedRegion, table: string) => Promise<unknown>;

/** Null when the table is missing or the source cannot be reached. */
export const createRawTableFetcher =
  (fetcher: typeof globalThis.fetch = globalThis.fetch): RawTableFetcher =>
  async (region, table) => {
    try {
      const response = await fetcher(
        `${RAW_MASTER_BASE_URL}/${repositoryByRegion[region]}/${table}.json`,
        { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) }
      );
      if (!response.ok) return null;
      return (await response.json()) as unknown;
    } catch {
      return null;
    }
  };

// One entry per region, so the cache cannot grow with the requests. `now` reads the clock at
// call time so tests can move it.
const REGION_COUNT = Object.keys(repositoryByRegion).length;
const regionCache = createSwrCache<RegionData | null>({
  freshMs: CACHE_TTL_MS,
  staleMs: CACHE_TTL_MS,
  failureMs: FAILURE_TTL_MS,
  maxEntries: REGION_COUNT,
  isFailure: (value) => value === null,
  now: () => Date.now()
});
const eventCache = createSwrCache<RegionEvents | null>({
  freshMs: CACHE_TTL_MS,
  staleMs: CACHE_TTL_MS,
  failureMs: FAILURE_TTL_MS,
  maxEntries: REGION_COUNT,
  isFailure: (value) => value === null,
  now: () => Date.now()
});

/** Test hook. */
export const clearTeamBuilderCache = (): void => {
  regionCache.clear();
  eventCache.clear();
};

const asObject = (value: unknown): Record<string, unknown> | null =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
const asNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const asString = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;
const asRows = (value: unknown): Record<string, unknown>[] =>
  Array.isArray(value)
    ? value.map(asObject).filter((row): row is Record<string, unknown> => row !== null)
    : [];
/** Every table the data is built from has rows; a failed or empty download is not a dataset. */
const allTablesPresent = (tables: Record<string, unknown>): boolean =>
  Object.values(tables).every((table) => Array.isArray(table) && table.length > 0);

const PARAM_TYPES = ["param1", "param2", "param3"] as const;

/** Per-level parameters from either the list form (JP/EN) or the dict form (TW/KR). */
export const readCardParams = (value: unknown): [number[], number[], number[]] => {
  const params: [number[], number[], number[]] = [[], [], []];
  if (Array.isArray(value)) {
    for (const row of asRows(value)) {
      const level = asNumber(row.cardLevel);
      const index = PARAM_TYPES.indexOf(row.cardParameterType as (typeof PARAM_TYPES)[number]);
      const power = asNumber(row.power);
      if (level === null || level < 1 || index < 0 || power === null) continue;
      params[index][level - 1] = power;
    }
  } else {
    const dict = asObject(value);
    PARAM_TYPES.forEach((key, index) => {
      const list = dict?.[key];
      if (Array.isArray(list)) params[index] = list.map((power) => asNumber(power) ?? 0);
    });
  }
  // A list with a gap would leave holes; fill them so the array stays plain JSON.
  return params.map((list) => Array.from(list, (power) => power ?? 0)) as [
    number[],
    number[],
    number[]
  ];
};

const readSkill = (row: Record<string, unknown>): TeamBuilderIndexSkill | null => {
  const id = asNumber(row.id);
  if (id === null) return null;
  const first = asObject(asRows(row.skillEffects)[0]);
  return {
    id,
    descriptionSpriteName: asString(row.descriptionSpriteName) ?? "",
    perfect: first?.activateNotesJudgmentType === "perfect",
    life: first?.skillEffectType === "score_up_condition_life"
  };
};

/** Score-up percent per skill level, from the first `score_up*` effect. */
export const readScoreUp = (row: Record<string, unknown> | undefined): number[] => {
  const effect = asRows(row?.skillEffects).find((item) =>
    String(item.skillEffectType ?? "").includes("score_up")
  );
  return asRows(effect?.skillEffectDetails).map(
    (detail) => asNumber(detail.activateEffectValue) ?? 0
  );
};

const titleCase = (value: string): string =>
  value.length === 0 ? value : value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();

const readCharacter = (row: Record<string, unknown>): TeamBuilderIndexCharacter | null => {
  const id = asNumber(row.id);
  if (id === null) return null;
  const firstName = asString(row.firstName);
  const givenName = asString(row.givenName) ?? "";
  const firstEnglish = asString(row.firstNameEnglish);
  const givenEnglish = asString(row.givenNameEnglish);
  const english = [givenEnglish, firstEnglish]
    .filter((part): part is string => part !== null)
    .map(titleCase)
    .join(" ");
  return {
    id,
    name: [firstName, givenName].filter(Boolean).join(" ") || `#${id}`,
    nameEnglish: english === "" ? null : english
  };
};

type RegionData = {
  index: TeamBuilderIndex;
  details: Map<number, TeamBuilderCardDetail>;
};

const episodeSlot = (row: Record<string, unknown>, order: number): number => {
  if (row.cardEpisodePartType === "first_part") return 0;
  if (row.cardEpisodePartType === "second_part") return 1;
  return order;
};

export const buildRegionData = (tables: {
  cards: unknown;
  skills: unknown;
  cardEpisodes: unknown;
  gameCharacters: unknown;
}): RegionData | null => {
  if (!allTablesPresent(tables)) return null;
  const cardRows = asRows(tables.cards);
  const skillRows = asRows(tables.skills);
  const skillById = new Map(skillRows.map((row) => [asNumber(row.id), row]));

  const episodesByCard = new Map<number, [number, number]>();
  const seen = new Map<number, number>();
  for (const row of asRows(tables.cardEpisodes)) {
    const cardId = asNumber(row.cardId);
    if (cardId === null) continue;
    const order = seen.get(cardId) ?? 0;
    seen.set(cardId, order + 1);
    const slot = episodeSlot(row, order);
    if (slot > 1) continue;
    const bonuses = episodesByCard.get(cardId) ?? [0, 0];
    bonuses[slot] = asNumber(row.power1BonusFixed) ?? 0;
    episodesByCard.set(cardId, bonuses);
  }

  const details = new Map<number, TeamBuilderCardDetail>();
  const cards: TeamBuilderIndexCard[] = [];
  for (const row of cardRows) {
    const id = asNumber(row.id);
    const characterId = asNumber(row.characterId);
    const rarityType = asString(row.cardRarityType);
    const attr = asString(row.attr);
    const assetbundleName = asString(row.assetbundleName);
    if (id === null || characterId === null || !rarityType || !attr || !assetbundleName) continue;
    const skillId = asNumber(row.skillId) ?? 0;
    const card: TeamBuilderIndexCard = {
      id,
      characterId,
      rarityType,
      attr,
      assetbundleName,
      skillId,
      supportUnit: asString(row.supportUnit) ?? "none"
    };
    cards.push(card);
    details.set(id, {
      ...card,
      params: readCardParams(row.cardParameters),
      trainingBonus: asNumber(row.specialTrainingPower1BonusFixed) ?? 0,
      episodeBonuses: episodesByCard.get(id) ?? [0, 0],
      scoreUp: readScoreUp(skillById.get(skillId))
    });
  }
  return {
    index: {
      status: "available",
      characters: asRows(tables.gameCharacters)
        .map(readCharacter)
        .filter((item): item is TeamBuilderIndexCharacter => item !== null),
      skills: skillRows
        .map(readSkill)
        .filter((item): item is TeamBuilderIndexSkill => item !== null),
      cards
    },
    details
  };
};

/** Null when a table cannot be read; a throwing fetcher counts as one that cannot. */
const fetchTables = async <K extends string>(
  region: TrackerSupportedRegion,
  names: readonly K[],
  fetchTable: RawTableFetcher
): Promise<Record<K, unknown>> => {
  const values = await Promise.all(
    names.map((name) => fetchTable(region, name).catch((): unknown => null))
  );
  return Object.fromEntries(names.map((name, index) => [name, values[index]])) as Record<
    K,
    unknown
  >;
};

const loadRegionData = (
  region: TrackerSupportedRegion,
  fetchTable: RawTableFetcher
): Promise<RegionData | null> =>
  regionCache.get(region, async () =>
    buildRegionData(
      await fetchTables(region, ["cards", "skills", "cardEpisodes", "gameCharacters"], fetchTable)
    )
  );

const UNAVAILABLE_INDEX: TeamBuilderIndex = {
  status: "unavailable",
  characters: [],
  skills: [],
  cards: []
};

/** The add-card dialog's data. */
export const loadTeamBuilderIndex = async (
  region: TrackerSupportedRegion,
  fetchTable: RawTableFetcher = createRawTableFetcher()
): Promise<TeamBuilderIndex> =>
  (await loadRegionData(region, fetchTable))?.index ?? UNAVAILABLE_INDEX;

/** Unknown ids are left out. */
export const loadTeamBuilderCards = async (
  region: TrackerSupportedRegion,
  ids: readonly number[],
  fetchTable: RawTableFetcher = createRawTableFetcher()
): Promise<{ status: "available" | "unavailable"; cards: TeamBuilderCardDetail[] }> => {
  const data = await loadRegionData(region, fetchTable);
  if (!data) return { status: "unavailable", cards: [] };
  return {
    status: "available",
    cards: ids
      .map((id) => data.details.get(id))
      .filter((card): card is TeamBuilderCardDetail => card !== undefined)
  };
};

type EventBonuses = Pick<TeamBuilderEventData, "deckBonuses" | "cardBonuses">;
/** Every event of the region by id. */
type RegionEvents = Map<number, EventBonuses>;

/** Deck and card bonuses of every event the `events` table lists, character units resolved. */
export const buildRegionEvents = (tables: {
  events: unknown;
  eventDeckBonuses: unknown;
  eventCards: unknown;
  gameCharacterUnits: unknown;
}): RegionEvents | null => {
  if (!allTablesPresent(tables)) return null;
  const events: RegionEvents = new Map();
  for (const row of asRows(tables.events)) {
    const id = asNumber(row.id);
    if (id !== null) events.set(id, { deckBonuses: [], cardBonuses: {} });
  }
  const units = new Map(asRows(tables.gameCharacterUnits).map((row) => [asNumber(row.id), row]));
  for (const row of asRows(tables.eventDeckBonuses)) {
    const event = events.get(asNumber(row.eventId) ?? -1);
    if (!event) continue;
    const unitRow = units.get(asNumber(row.gameCharacterUnitId));
    event.deckBonuses.push({
      bonusRate: asNumber(row.bonusRate) ?? 0,
      gameCharacterUnitId: unitRow ? asNumber(unitRow.id) : null,
      cardAttr: asString(row.cardAttr),
      gameCharacterId: unitRow ? asNumber(unitRow.gameCharacterId) : null,
      unit: unitRow ? asString(unitRow.unit) : null
    });
  }
  for (const row of asRows(tables.eventCards)) {
    const event = events.get(asNumber(row.eventId) ?? -1);
    const cardId = asNumber(row.cardId);
    if (event && cardId !== null && !(cardId in event.cardBonuses))
      event.cardBonuses[cardId] = asNumber(row.bonusRate) ?? 0;
  }
  return events;
};

/** Unavailable when the tables cannot be read or the region has no such event. */
export const loadTeamBuilderEvent = async (
  region: TrackerSupportedRegion,
  eventId: number,
  fetchTable: RawTableFetcher = createRawTableFetcher()
): Promise<TeamBuilderEventData> => {
  const events = await eventCache.get(region, async () =>
    buildRegionEvents(
      await fetchTables(
        region,
        ["events", "eventDeckBonuses", "eventCards", "gameCharacterUnits"],
        fetchTable
      )
    )
  );
  const event = events?.get(eventId);
  return event
    ? { status: "available", eventId, ...event }
    : { status: "unavailable", eventId, deckBonuses: [], cardBonuses: {} };
};

/** `1,2,3` to ids; null for anything else or too many. */
export const parseCardIds = (value: string | null): number[] | null => {
  if (value === null || value.trim() === "") return [];
  const ids = value.split(",").map((part) => Number(part.trim()));
  if (ids.length > MAX_DETAIL_IDS || ids.some((id) => !Number.isSafeInteger(id) || id <= 0))
    return null;
  return [...new Set(ids)];
};
