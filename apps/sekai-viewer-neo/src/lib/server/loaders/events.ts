import { payloadOf, sekaiApiBase } from "#lib/server/sekai-api.js";
import {
  arr,
  eventBonusAttr,
  eventBonusCharacters,
  num,
  obj,
  objs,
  str,
  thinPoints,
  time,
  toEventCards,
  toEventDeckBonuses,
  toEventStoryEpisodes,
  toEventSummary,
  toGachaCardMeta,
  toRankingPoints,
  toRarityBonuses,
  type EventSummary,
  type MasterApi,
  type RankingPoint,
  type Region
} from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";
import { optional } from "../api.js";
import { skipEdgeCache } from "../page-cache.js";

// The event layer (spec III.2): the event, its bonus, cards, songs, gacha, story and rewards from
// the master API, and its ranking from sekai-api (streamed: it arrives after the page). The
// ranking is one snapshot of the top 100 and the borders; a running event also gets the
// snapshot about an hour earlier, for the speed per hour. The chart's graphs load on demand
// (`/api/ranking/<region>/<id>`).

/** A player's leader card; the art fields are filled for the top 100 only. */
export type RankingCard = {
  readonly id: number;
  /** Shown with its trained art (the player's choice). */
  readonly trained: boolean;
  readonly assetBundleName: string | null;
  readonly attr: string | null;
  readonly rarity: string | null;
};

/** One place of a ranking snapshot: each of the top 100, or a border. */
export type RankingTier = {
  readonly rank: number;
  readonly score: number;
  /** Points per hour at this rank over about the last hour (running events only). */
  readonly speed: number | null;
  readonly name: string | null;
  readonly card: RankingCard | null;
};

export type EventRanking =
  | { readonly status: "available"; readonly updatedAt: number; readonly tiers: RankingTier[] }
  | { readonly status: "unavailable" };

/** Regions with ranking data in sekai-api. */
export const rankingRegions: readonly Region[] = ["jp", "tw", "en", "kr"];
const RANKING_TIMEOUT_MS = 8_000;
const CHART_POINTS = 160;
const HOUR_MS = 3_600_000;
/** Places a snapshot carries: the top 100 and the borders, 119 on JP. */
const SNAPSHOT_LIMIT = 200;

/** A sekai-api response's JSON, or null on any failure. */
const getJson = async (fetch: typeof globalThis.fetch, url: string): Promise<unknown> => {
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(RANKING_TIMEOUT_MS) });
    if (response.status >= 500) skipEdgeCache();
    return response.ok ? await response.json() : null;
  } catch {
    skipEdgeCache();
    return null;
  }
};

/** Unwraps sekai-api's `{ status, data }` envelope. */
export type SnapshotTime = { readonly at: number; readonly raw: string };

/** The snapshot times of `/event/{id}/rankings/time`, oldest first, each once. */
export const toSnapshotTimes = (payload: unknown): SnapshotTime[] => {
  const byTime = new Map<number, string>();
  for (const value of arr(payloadOf(payload))) {
    const raw = str(value);
    const at = Date.parse(raw ?? "");
    if (raw !== null && Number.isFinite(at)) byTime.set(at, raw);
  }
  return [...byTime.entries()]
    .sort(([left], [right]) => left - right)
    .map(([at, raw]) => ({ at, raw }));
};

export type RankingSnapshot = { readonly at: number; readonly tiers: RankingTier[] };

/**
 * The places of one snapshot (`/event/live` or `/event/{id}/rankings?timestamp=`), by rank: only
 * the event's own rows at the latest time in the payload. Null when there are none.
 */
export const toRankingSnapshot = (payload: unknown, eventId: number): RankingSnapshot | null => {
  const data = payloadOf(payload);
  const rows = Array.isArray(data) ? objs(data) : objs(obj(data)?.eventRankings);
  const parsed = rows
    .filter((row) => num(row.eventId) === null || num(row.eventId) === eventId)
    .map((row) => ({ row, at: Date.parse(str(row.timestamp) ?? "") }))
    .filter(({ at }) => Number.isFinite(at));
  const at = Math.max(...parsed.map((item) => item.at));
  const byRank = new Map<number, RankingTier>();
  for (const { row, at: rowAt } of parsed) {
    const rank = num(row.rank);
    const score = num(row.score);
    if (rowAt !== at || rank === null || rank <= 0 || score === null || byRank.has(rank)) continue;
    const userCard = obj(row.userCard);
    const cardId = num(userCard?.cardId);
    byRank.set(rank, {
      rank,
      score,
      speed: null,
      name: str(row.userName),
      card:
        cardId === null
          ? null
          : {
              id: cardId,
              trained: str(userCard?.defaultImage) === "special_training",
              assetBundleName: null,
              attr: null,
              rarity: null
            }
    });
  }
  if (byRank.size === 0) return null;
  return { at, tiers: [...byRank.values()].sort((left, right) => left.rank - right.rank) };
};

/**
 * The snapshot to measure speed from: the one nearest an hour before `at`, at least 30 minutes
 * back; null without one.
 */
export const speedBaseTime = (times: readonly SnapshotTime[], at: number): SnapshotTime | null => {
  let base: SnapshotTime | null = null;
  for (const entry of times) {
    const age = at - entry.at;
    if (age < HOUR_MS / 2) continue;
    if (base === null || Math.abs(age - HOUR_MS) < Math.abs(at - base.at - HOUR_MS)) base = entry;
  }
  return base;
};

/** `latest` with each rank's points per hour since `earlier`. */
export const withSpeed = (latest: RankingSnapshot, earlier: RankingSnapshot): RankingTier[] => {
  const hours = (latest.at - earlier.at) / HOUR_MS;
  if (hours <= 0) return latest.tiers;
  const before = new Map(earlier.tiers.map((tier) => [tier.rank, tier.score]));
  return latest.tiers.map((tier) => {
    const score = before.get(tier.rank);
    return score === undefined ? tier : { ...tier, speed: (tier.score - score) / hours };
  });
};

/**
 * The top 100's leader cards with their art from the master API (one batch request; at most 100
 * different cards). The tiers stay as they are when it fails.
 */
const withCardArt = async (
  api: MasterApi,
  region: Region,
  tiers: RankingTier[]
): Promise<RankingTier[]> => {
  const ids = [
    ...new Set(tiers.flatMap((tier) => (tier.rank <= 100 && tier.card ? [tier.card.id] : [])))
  ];
  if (ids.length === 0) return tiers;
  let body: unknown;
  try {
    body = await api.get(`cards/${region}/batch`, { ids: ids.join(",") });
  } catch {
    skipEdgeCache();
    return tiers;
  }
  const meta = new Map(
    objs(obj(body)?.items)
      .map(toGachaCardMeta)
      .filter((card) => card !== null)
      .map((card) => [card.id, card])
  );
  return tiers.map((tier) => {
    const card = tier.rank <= 100 && tier.card ? meta.get(tier.card.id) : undefined;
    if (!card || !tier.card) return tier;
    const { assetBundleName, attr, rarity } = card;
    return { ...tier, card: { ...tier.card, assetBundleName, attr, rarity } };
  });
};

/**
 * An event's latest ranking snapshot (the final one once it ended), or unavailable. Never rejects.
 * With `after` (a snapshot time the visitor already has), a running event whose live snapshot is
 * no newer answers unchanged without reading the rest.
 */
export function loadEventRanking(
  fetch: typeof globalThis.fetch,
  api: MasterApi,
  region: Region,
  event: EventSummary,
  now?: number
): Promise<EventRanking>;
export function loadEventRanking(
  fetch: typeof globalThis.fetch,
  api: MasterApi,
  region: Region,
  event: EventSummary,
  now: number,
  after: number
): Promise<EventRanking | { readonly status: "unchanged" }>;
export async function loadEventRanking(
  fetch: typeof globalThis.fetch,
  api: MasterApi,
  region: Region,
  event: EventSummary,
  now = Date.now(),
  after: number | null = null
): Promise<EventRanking | { readonly status: "unchanged" }> {
  const base = sekaiApiBase();
  if (base === null || !rankingRegions.includes(region)) return { status: "unavailable" };
  if (event.startAt !== null && event.startAt > now) return { status: "unavailable" };
  const end = event.aggregateAt ?? event.closedAt;
  const live = end !== null && now < end;
  const rankings = `${base}/event/${event.id}/rankings`;
  const snapshotUrl = (entry: SnapshotTime): string =>
    `${rankings}?${new URLSearchParams({ region, timestamp: entry.raw, limit: String(SNAPSHOT_LIMIT) })}`;

  const liveUrl = `${base}/event/live?${new URLSearchParams({ region })}`;
  const timesUrl = `${rankings}/time?${new URLSearchParams({ region })}`;
  let current: unknown;
  let timesBody: unknown;
  if (live && after !== null) {
    current = await getJson(fetch, liveUrl);
    const at = toRankingSnapshot(current, event.id)?.at;
    if (at !== undefined && at <= after) return { status: "unchanged" };
    timesBody = await getJson(fetch, timesUrl);
  } else {
    [current, timesBody] = await Promise.all([
      live ? getJson(fetch, liveUrl) : null,
      getJson(fetch, timesUrl)
    ]);
  }
  const times = toSnapshotTimes(timesBody);
  let latest = live ? toRankingSnapshot(current, event.id) : null;
  if (latest === null) {
    const last = times.at(-1);
    if (last) latest = toRankingSnapshot(await getJson(fetch, snapshotUrl(last)), event.id);
  }
  if (latest === null) return { status: "unavailable" };

  const earlierTime = live ? speedBaseTime(times, latest.at) : null;
  const [earlier, tiers] = await Promise.all([
    earlierTime ? getJson(fetch, snapshotUrl(earlierTime)) : null,
    withCardArt(api, region, latest.tiers)
  ]);
  const before = toRankingSnapshot(earlier, event.id);
  return {
    status: "available",
    updatedAt: latest.at,
    tiers: before ? withSpeed({ at: latest.at, tiers }, before) : tiers
  };
}

/**
 * One rank's score over an event, thinned for the chart; null when sekai-api has none.
 * Never rejects.
 */
export const loadRankingGraph = async (
  fetch: typeof globalThis.fetch,
  region: Region,
  eventId: number,
  rank: number
): Promise<RankingPoint[] | null> => {
  const base = sekaiApiBase();
  if (base === null || !rankingRegions.includes(region)) return null;
  const query = new URLSearchParams({ region, rank: String(rank) });
  const body = await getJson(fetch, `${base}/event/${eventId}/rankings/graph?${query}`);
  const points = body === null ? [] : toRankingPoints(body);
  return points.length === 0 ? null : thinPoints(points, CHART_POINTS);
};

export type EventSong = {
  readonly id: number;
  readonly title: string;
  readonly assetBundleName: string | null;
};

export type EventGacha = {
  readonly id: number;
  readonly name: string;
  readonly startAt: number | null;
};

/** The gacha that features an event's cards: the one starting nearest the event. */
const findEventGacha = async (
  api: MasterApi,
  region: Region,
  cardId: number | undefined,
  startAt: number | null
): Promise<EventGacha | null> => {
  if (cardId === undefined) return null;
  const body = await optional(() => api.get(`cards/${region}/${cardId}/gachas`));
  const gachas = objs(body?.gachas)
    .map((gacha) => ({
      id: num(gacha.id),
      name: str(gacha.name) ?? "",
      startAt: time(gacha.startAt)
    }))
    .filter((gacha): gacha is EventGacha => gacha.id !== null);
  const distance = (gacha: EventGacha): number =>
    startAt === null || gacha.startAt === null ? Infinity : Math.abs(gacha.startAt - startAt);
  return gachas.sort((left, right) => distance(left) - distance(right))[0] ?? null;
};

/** One event with everything its layer and page show. */
export const loadEventDetail = async (
  api: MasterApi,
  fetch: typeof globalThis.fetch,
  region: Region,
  id: number
) => {
  const [detail, stories] = await Promise.all([
    api.get(`events/${region}/${id}/detail`),
    optional(() => api.get(`eventStories/${region}/list`, { event_id: id }))
  ]);
  const event = toEventSummary(detail.event);
  if (event === null) error(404, "Not found");

  const bonuses = obj(detail.bonuses);
  const deckBonuses = toEventDeckBonuses(bonuses?.eventDeckBonuses);
  const cards = toEventCards(obj(detail.cards)?.items);
  const featured = cards.find((card) => card.rarity === "rarity_4" && card.bonusRate > 0);
  const gacha = await findEventGacha(api, region, featured?.cardId, event.startAt);

  const songs: EventSong[] = objs(obj(detail.musics)?.items)
    .map((music) => ({
      id: num(music.musicId) ?? 0,
      title: str(music.title) ?? "",
      assetBundleName: str(music.assetbundleName)
    }))
    .filter((music) => music.id > 0);

  const story = objs(stories?.items).find((item) => num(item.eventId) === id) ?? null;
  const rewardSummary = obj(obj(detail.rewards)?.summary);
  const virtualLive = obj(obj(detail.event)?.virtualLive);

  return {
    region,
    loadedAt: Date.now(),
    event,
    unitName: str(obj(obj(detail.event)?.unit)?.unitName),
    bonus: {
      characters: eventBonusCharacters(deckBonuses),
      attr: eventBonusAttr(deckBonuses),
      deck: deckBonuses,
      rarity: toRarityBonuses(bonuses?.eventRarityBonusRates)
    },
    cards,
    songs,
    gacha,
    story: story
      ? { outline: str(story.outline), episodes: toEventStoryEpisodes(story) }
      : { outline: null, episodes: [] },
    rewardTiers: num(rewardSummary?.totalRangeCount),
    virtualLive:
      virtualLive && num(virtualLive.id) !== null
        ? { id: num(virtualLive.id) as number, name: str(virtualLive.name) ?? "" }
        : null,
    // Streamed: the page shows before sekai-api answers.
    ranking: loadEventRanking(fetch, api, region, event)
  };
};

export type EventDetailData = Awaited<ReturnType<typeof loadEventDetail>>;
