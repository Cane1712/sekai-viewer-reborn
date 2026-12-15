// Event page data beyond the event detail API's preview, from other endpoints and raw tables.
import {
  getEventsByRegionByIdHonorBonuses,
  getEventsByRegionByIdRewards,
  getWorldBloomsByRegionList
} from "@platform/sekai-master-api-sdk";
import { listBoostCards, type BoostDeckBonus } from "#classic/event-boost.js";
import { getMasterApiV1BaseUrl } from "#content/lib/server/catalogue-data.js";
import { loadEventCatalogue } from "./event-catalogue.js";
import { loadCardIndex } from "./gacha-card-index.js";
import { fetchRawMasterTable, getRawMasterTableUrl, isRawMasterRegion } from "./master-db-raw.js";

type Row = Record<string, unknown>;
const num = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const str = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;
const obj = (value: unknown): Row | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Row) : null;
const rows = (value: unknown): Row[] =>
  Array.isArray(value) ? value.flatMap((entry) => (obj(entry) ? [entry as Row] : [])) : [];

/** A reward box item, in the shape `ResourceBox` takes. */
export type RewardDetail = {
  resourceType: string | null;
  resourceId: number | null;
  resourceQuantity: number | null;
  resourceLevel: number | null;
  resourceRarity: string | null;
  resourceName: string | null;
  resourceAssetbundleName: string | null;
};

export type RankingRewardRange = {
  id: number;
  fromRank: number | null;
  toRank: number | null;
  details: RewardDetail[];
};

export const toRewardDetail = (row: Row): RewardDetail => {
  const honor = obj(row.honor);
  return {
    resourceType: str(row.resourceType),
    resourceId: num(row.resourceId),
    resourceQuantity: num(row.resourceQuantity),
    resourceLevel: num(row.resourceLevel),
    resourceRarity: str(row.resourceRarity) ?? str(honor?.honorRarity),
    resourceName: str(row.resourceName) ?? str(honor?.name),
    resourceAssetbundleName: str(row.resourceAssetbundleName) ?? str(honor?.assetbundleName)
  };
};

const bySeq = (a: Row, b: Row): number => (num(a.seq) ?? 0) - (num(b.seq) ?? 0);

/** The event times the page lists (epoch milliseconds), read from the detail API's event. */
export type EventTimes = {
  startAt: number | null;
  aggregateAt: number | null;
  closedAt: number | null;
  rankingAnnounceAt: number | null;
  distributionStartAt: number | null;
};

export const parseEventTimes = (payload: unknown): EventTimes => {
  const event = obj(obj(payload)?.event) ?? obj(payload) ?? {};
  return {
    startAt: num(event.startAt),
    aggregateAt: num(event.aggregateAt),
    closedAt: num(event.closedAt),
    rankingAnnounceAt: num(event.rankingAnnounceAt),
    distributionStartAt: num(event.distributionStartAt)
  };
};

/**
 * The event's times from the raw `events` table; the detail API's parser keeps only the start
 * and end.
 */
export const fetchEventTimes = async (
  region: string,
  eventId: number
): Promise<EventTimes | null> => {
  if (!isRawMasterRegion(region)) return null;
  const events = await fetchRawMasterTable(region, "events");
  const row = events?.find((event) => event.id === eventId);
  return row ? parseEventTimes(row) : null;
};

/**
 * The leader character of each title bonus (World Link chapters), in the order the honor bonus
 * API lists them; the shared parser drops the field.
 */
export type HonorBonusLeader = { honorId: number; leaderGameCharacterId: number | null };

export const fetchHonorBonusLeaders = async (
  baseUrl: string,
  region: string,
  eventId: string
): Promise<HonorBonusLeader[] | null> => {
  try {
    const response = await getEventsByRegionByIdHonorBonuses({
      baseUrl,
      path: { region, id: eventId }
    });
    if (response.error) return null;
    const payload = response.data as unknown;
    const list = Array.isArray(payload)
      ? rows(payload)
      : rows(obj(payload)?.items ?? obj(payload)?.eventHonorBonuses);
    return list.flatMap((row) => {
      const honorId = num(row.honorId);
      if (honorId === null) return [];
      const leader = num(row.leaderGameCharacterId);
      return [{ honorId, leaderGameCharacterId: leader !== null && leader > 0 ? leader : null }];
    });
  } catch {
    return null;
  }
};

/** Every ranking reward range of the event (the detail API carries only a preview). */
export const parseRankingRewards = (payload: unknown): RankingRewardRange[] =>
  rows(obj(payload)?.items).flatMap((range) => {
    const id = num(range.id);
    if (id === null) return [];
    const reward = rows(range.eventRankingRewards).sort(bySeq)[0];
    const details = rows(obj(reward?.resourceBox)?.details).sort(bySeq).map(toRewardDetail);
    return [{ id, fromRank: num(range.fromRank), toRank: num(range.toRank), details }];
  });

export const fetchEventRankingRewards = async (
  baseUrl: string,
  region: string,
  eventId: string
): Promise<RankingRewardRange[] | null> => {
  try {
    const response = await getEventsByRegionByIdRewards({ baseUrl, path: { region, id: eventId } });
    if (response.error) return null;
    return parseRankingRewards(response.data).sort(
      (a, b) => (a.fromRank ?? 0) - (b.fromRank ?? 0) || a.id - b.id
    );
  } catch {
    return null;
  }
};

export type BoostCardItem = {
  cardId: number;
  characterId: number;
  attr: string | null;
  rarityType: string | null;
  assetBundleName: string | null;
  title: string | null;
  initialSpecialTrainingStatus: string | null;
  minBonus: number;
  maxBonus: number;
};

/**
 * An event's boost cards: `missing` when the region has no such event, `unavailable` when a
 * source could not be read (the answer would be incomplete).
 */
export type EventBoostCards =
  { status: "ok"; cards: BoostCardItem[] } | { status: "missing" } | { status: "unavailable" };

/**
 * The cards that boost the event. Without `spoiler` only cards out by `now` are listed, as the
 * master API lists them without spoilers.
 */
export const fetchEventBoostCards = async (
  baseUrl: string,
  region: string,
  eventId: number,
  spoiler: boolean,
  now: number = Date.now()
): Promise<EventBoostCards> => {
  if (!isRawMasterRegion(region)) return { status: "ok", cards: [] };
  const [catalogue, cards, deckRows, eventCardRows] = await Promise.all([
    // The event page shows an event before it starts, so its times come from the full list.
    loadEventCatalogue(baseUrl, region, true),
    loadCardIndex(baseUrl, region, spoiler),
    fetchRawMasterTable(region, "eventDeckBonuses"),
    fetchRawMasterTable(region, "eventCards")
  ]);
  const event = catalogue.events.find((entry) => entry.id === eventId);
  if (!event) return { status: "missing" };
  if (!deckRows || !eventCardRows || catalogue.characterUnits.size === 0) {
    return { status: "unavailable" };
  }
  const deckBonuses: BoostDeckBonus[] = deckRows
    .filter((row) => row.eventId === eventId)
    .map((row) => ({
      gameCharacterUnitId: num(row.gameCharacterUnitId),
      cardAttr: str(row.cardAttr),
      bonusRate: num(row.bonusRate) ?? 0
    }));
  const eventCardRates = new Map<number, number>();
  for (const row of eventCardRows) {
    const cardId = num(row.cardId);
    const rate = num(row.bonusRate);
    if (row.eventId === eventId && cardId !== null && rate !== null)
      eventCardRates.set(cardId, rate);
  }
  const aggregateAt = event.aggregateAt ?? Number.POSITIVE_INFINITY;
  const boostCards = listBoostCards({
    eventId,
    aggregateAt: spoiler ? aggregateAt : Math.min(aggregateAt, now),
    cards: cards.values(),
    deckBonuses,
    characterUnits: catalogue.characterUnits,
    eventCardRates
  }).map(({ card, minBonus, maxBonus }) => ({
    cardId: card.id,
    characterId: card.characterId,
    attr: card.attr,
    rarityType: card.rarityType,
    assetBundleName: card.assetbundleName,
    title: card.prefix,
    initialSpecialTrainingStatus: card.initialSpecialTrainingStatus,
    minBonus,
    maxBonus
  }));
  return { status: "ok", cards: boostCards };
};

export type CheerfulCarnival = {
  /** The summary's id (the `cheerful_carnival_themes:<id>` content key). */
  summaryId?: number | null;
  theme: string | null;
  midtermAnnounce1At: number | null;
  midtermAnnounce2At: number | null;
  teams: { id: number; teamName: string | null; assetbundleName: string | null }[];
};

export const fetchCheerfulCarnival = async (
  region: string,
  eventId: number
): Promise<CheerfulCarnival | null> => {
  if (!isRawMasterRegion(region)) return null;
  const [summaries, teams] = await Promise.all([
    fetchRawMasterTable(region, "cheerfulCarnivalSummaries"),
    fetchRawMasterTable(region, "cheerfulCarnivalTeams")
  ]);
  const summary = summaries?.find((row) => row.eventId === eventId);
  const eventTeams = (teams ?? [])
    .filter((row) => row.eventId === eventId)
    .sort(bySeq)
    .flatMap((row) => {
      const id = num(row.id);
      return id === null
        ? []
        : [{ id, teamName: str(row.teamName), assetbundleName: str(row.assetbundleName) }];
    });
  if (!summary || eventTeams.length < 2) return null;
  return {
    summaryId: num(summary.id),
    theme: str(summary.theme),
    midtermAnnounce1At: num(summary.midtermAnnounce1At),
    midtermAnnounce2At: num(summary.midtermAnnounce2At),
    teams: eventTeams
  };
};

export type WorldBloomChapter = {
  chapterNo: number;
  gameCharacterId: number | null;
  chapterStartAt: number | null;
  aggregateAt: number | null;
  chapterEndAt: number | null;
  rankings: RankingRewardRange[];
};

const CHAPTER_REWARD_PURPOSE = "world_bloom_chapter_ranking_reward";
const BOX_TTL_MS = 60 * 60 * 1000;
const BOX_TIMEOUT_MS = 90_000;
type BoxIndex = Map<number, RewardDetail[]>;
const boxCache = new Map<string, { expiresAt: number; value: Promise<BoxIndex | null> }>();

/** Reward boxes of World Link chapter rankings, from the raw table (only that purpose kept). */
export const parseChapterRewardBoxes = (text: string): BoxIndex => {
  const parsed = JSON.parse(text, (_key, value: unknown) => {
    const row = obj(value);
    if (row && "details" in row && "resourceBoxPurpose" in row) {
      return row.resourceBoxPurpose === CHAPTER_REWARD_PURPOSE ? row : undefined;
    }
    return value;
  }) as unknown;
  const index: BoxIndex = new Map();
  for (const box of rows(parsed)) {
    const id = num(box.id);
    if (id !== null) index.set(id, rows(box.details).sort(bySeq).map(toRewardDetail));
  }
  return index;
};

const loadChapterRewardBoxes = (region: string): Promise<BoxIndex | null> => {
  if (!isRawMasterRegion(region)) return Promise.resolve(null);
  const now = Date.now();
  const cached = boxCache.get(region);
  if (cached && cached.expiresAt > now) return cached.value;
  const value = (async (): Promise<BoxIndex | null> => {
    try {
      const response = await fetch(getRawMasterTableUrl(region, "resourceBoxes"), {
        signal: AbortSignal.timeout(BOX_TIMEOUT_MS)
      });
      return response.ok ? parseChapterRewardBoxes(await response.text()) : null;
    } catch {
      return null;
    }
  })();
  boxCache.set(region, { expiresAt: now + BOX_TTL_MS, value });
  void value.then((index) => {
    if (index === null && boxCache.get(region)?.value === value) boxCache.delete(region);
  });
  return value;
};

export const fetchWorldBloomChapters = async (
  baseUrl: string,
  region: string,
  eventId: number
): Promise<WorldBloomChapter[] | null> => {
  try {
    const response = await getWorldBloomsByRegionList({
      baseUrl: getMasterApiV1BaseUrl(baseUrl),
      path: { region },
      query: { page: 1, page_size: 100, spoiler: true, sort_by: "id", sort_order: "asc" }
    });
    if (response.error || !response.data) return null;
    const chapters = rows((response.data as Row).items)
      .filter((row) => row.eventId === eventId)
      .sort((a, b) => (num(a.chapterNo) ?? 0) - (num(b.chapterNo) ?? 0));
    if (chapters.length === 0) return [];
    const [ranges, boxes] = await Promise.all([
      isRawMasterRegion(region)
        ? fetchRawMasterTable(region, "worldBloomChapterRankingRewardRanges")
        : Promise.resolve(null),
      loadChapterRewardBoxes(region)
    ]);
    const eventRanges = (ranges ?? []).filter((row) => row.eventId === eventId);
    return chapters.flatMap((chapter) => {
      const chapterNo = num(chapter.chapterNo);
      if (chapterNo === null) return [];
      const gameCharacterId = num(chapter.gameCharacterId);
      const rankings = eventRanges
        .filter((row) => num(row.gameCharacterId) === gameCharacterId)
        .flatMap((row) => {
          const id = num(row.id);
          if (id === null) return [];
          const boxId = num(row.resourceBoxId);
          return [
            {
              id,
              fromRank: num(row.fromRank),
              toRank: num(row.toRank),
              details: (boxId !== null ? boxes?.get(boxId) : null) ?? []
            }
          ];
        })
        .sort((a, b) => (a.fromRank ?? 0) - (b.fromRank ?? 0));
      return [
        {
          chapterNo,
          gameCharacterId,
          chapterStartAt: num(chapter.chapterStartAt),
          aggregateAt: num(chapter.aggregateAt),
          chapterEndAt: num(chapter.chapterEndAt),
          rankings
        }
      ];
    });
  } catch {
    return null;
  }
};
