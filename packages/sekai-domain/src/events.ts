// Events: the master API's event records, their bonuses, story episodes and progress, and the
// ranking borders of sekai-api. Event points and the target planner are in event-points.ts and
// event-plan.ts, exported from here too.

import { num, obj, objs, str, time } from "./values.js";

export * from "./event-points.js";
export * from "./event-plan.js";

export type EventSummary = {
  readonly id: number;
  readonly name: string;
  readonly eventType: string | null;
  /** Unit code ("street"…), or null for a mixed event. */
  readonly unit: string | null;
  readonly assetBundleName: string | null;
  readonly bannerCharacterId: number | null;
  readonly startAt: number | null;
  /** End of the ranking period. */
  readonly aggregateAt: number | null;
  /** When the final ranking is out; only the event detail has it, the list does not. */
  readonly rankingAnnounceAt: number | null;
  readonly closedAt: number | null;
};

/** An event of the list or `detail.event`, or null without an ID. */
export const toEventSummary = (value: unknown): EventSummary | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  const unit = obj(raw.unit);
  return {
    id,
    name: str(raw.name) ?? "",
    eventType: str(raw.eventType),
    unit: unit ? str(unit.unit) : str(raw.unit),
    assetBundleName: str(raw.assetbundleName),
    bannerCharacterId:
      num(raw.bannerGameCharacterId) ?? num(obj(raw.bannerGameCharacter)?.gameCharacterId),
    startAt: time(raw.startAt),
    aggregateAt: time(raw.aggregateAt),
    rankingAnnounceAt: time(raw.rankingAnnounceAt),
    closedAt: time(raw.closedAt)
  };
};

export type EventPhase = "upcoming" | "ongoing" | "aggregating" | "ended";

/**
 * Time from the end of the ranking to the final ranking: 10 minutes for every event of every
 * region (the latest 40 of each, 2026-12-20). Used when the record has no `rankingAnnounceAt`.
 */
const RANKING_ANNOUNCE_DELAY_MS = 10 * 60_000;

/**
 * Where an event stands at `now`: ranking runs until `aggregateAt`, the ranking is tallied until
 * `rankingAnnounceAt`, and then the event is over, though the game keeps it open until `closedAt`.
 */
export const eventPhase = (event: EventSummary, now: number): EventPhase => {
  const end = event.aggregateAt ?? event.closedAt;
  if (event.startAt !== null && now < event.startAt) return "upcoming";
  if (end !== null && now < end) return "ongoing";
  const announced =
    event.rankingAnnounceAt ??
    (event.aggregateAt === null ? null : event.aggregateAt + RANKING_ANNOUNCE_DELAY_MS);
  if (announced !== null && now < announced) return "aggregating";
  return "ended";
};

const DAY_MS = 86_400_000;

export type EventProgress = {
  /** Day of the event, from 1; 0 before it starts. */
  readonly day: number;
  /** Days the event lasts, counting a part day as one. */
  readonly days: number;
  /** Elapsed share of the period, 0–1. */
  readonly fraction: number;
};

export const eventProgress = (start: number, end: number, now: number): EventProgress => {
  const length = Math.max(1, end - start);
  const elapsed = Math.min(Math.max(now - start, 0), length);
  return {
    day: now < start ? 0 : Math.min(Math.floor(elapsed / DAY_MS) + 1, Math.ceil(length / DAY_MS)),
    days: Math.ceil(length / DAY_MS),
    fraction: elapsed / length
  };
};

/** One `eventDeckBonuses` row: a character (with a unit for virtual singers), an attribute, or both. */
export type EventDeckBonus = {
  readonly characterId: number | null;
  readonly unit: string | null;
  readonly attr: string | null;
  readonly rate: number;
};

export const toEventDeckBonuses = (items: unknown): EventDeckBonus[] =>
  objs(items)
    .map((row) => ({
      characterId: num(row.gameCharacterId),
      unit: str(row.unit),
      attr: str(row.cardAttr),
      rate: num(row.bonusRate) ?? 0
    }))
    .filter((row) => row.characterId !== null || row.attr !== null);

/** The bonus characters, in the table's order. */
export const eventBonusCharacters = (bonuses: readonly EventDeckBonus[]): number[] => [
  ...new Set(bonuses.map((row) => row.characterId).filter((id): id is number => id !== null))
];

/** The bonus attribute, if the event has one. */
export const eventBonusAttr = (bonuses: readonly EventDeckBonus[]): string | null =>
  bonuses.find((row) => row.attr !== null)?.attr ?? null;

export type BonusCard = {
  readonly characterId: number | null;
  readonly attr: string | null;
  readonly supportUnit: string | null;
};

export type BonusMatch = { readonly kind: "full" | "character" | "attr"; readonly rate: number };

/**
 * A virtual singer counts for a unit row with that unit as support unit; for a row of their own
 * ("piapro") without one.
 */
const sameCharacter = (card: BonusCard, row: EventDeckBonus): boolean => {
  if (row.characterId === null || card.characterId !== row.characterId) return false;
  if (row.unit === null || card.characterId <= 20) return true;
  const support = card.supportUnit && card.supportUnit !== "none" ? card.supportUnit : "piapro";
  return support === row.unit;
};

/** The deck-bonus row a card matches best, or null. */
export const cardBonusMatch = (
  card: BonusCard,
  bonuses: readonly EventDeckBonus[]
): BonusMatch | null => {
  let best: BonusMatch | null = null;
  for (const row of bonuses) {
    const character = row.characterId === null || sameCharacter(card, row);
    const attr = row.attr === null || row.attr === card.attr;
    if (!character || !attr) continue;
    const kind =
      row.characterId !== null && row.attr !== null
        ? "full"
        : row.characterId !== null
          ? "character"
          : "attr";
    if (best === null || row.rate > best.rate) best = { kind, rate: row.rate };
  }
  return best;
};

/** `eventRarityBonusRates`: the bonus a card's rarity adds at a master rank. */
export type RarityBonus = {
  readonly rarity: string;
  readonly masterRank: number;
  readonly rate: number;
};

export const toRarityBonuses = (items: unknown): RarityBonus[] =>
  objs(items)
    .map((row) => ({
      rarity: str(row.cardRarityType),
      masterRank: num(row.masterRank) ?? 0,
      rate: num(row.bonusRate) ?? 0
    }))
    .filter((row): row is RarityBonus => row.rarity !== null);

export const rarityBonusRate = (
  rates: readonly RarityBonus[],
  rarity: string | null,
  masterRank = 0
): number => rates.find((row) => row.rarity === rarity && row.masterRank === masterRank)?.rate ?? 0;

/** An event card (`detail.cards.items`): the card and the bonus it adds in its own event. */
export type EventCard = {
  readonly cardId: number;
  readonly prefix: string;
  readonly assetBundleName: string | null;
  readonly attr: string | null;
  readonly rarity: string | null;
  readonly bonusRate: number;
};

export const toEventCards = (items: unknown): EventCard[] =>
  objs(items)
    .map((row) => ({
      cardId: num(row.cardId),
      prefix: str(row.prefix) ?? "",
      assetBundleName: str(row.assetbundleName),
      attr: str(row.attr),
      rarity: str(row.cardRarityType),
      bonusRate: num(row.bonusRate) ?? 0
    }))
    .filter((row): row is EventCard => row.cardId !== null);

/** The character of a card from its asset bundle ("res012_no058" → 12). */
export const characterOfCardBundle = (bundle: string | null | undefined): number | null => {
  const match = /^res(\d{3})_/.exec(bundle ?? "");
  return match ? Number(match[1]) : null;
};

export type EventStoryEpisode = {
  readonly episodeNo: number;
  readonly title: string;
  readonly scenarioId: string | null;
};

/** The episodes of an `eventStories` item, in order. */
export const toEventStoryEpisodes = (story: unknown): EventStoryEpisode[] =>
  objs(obj(story)?.eventStoryEpisodes)
    .map((row) => ({
      episodeNo: num(row.episodeNo),
      title: str(row.title) ?? "",
      scenarioId: str(row.scenarioId)
    }))
    .filter((row): row is EventStoryEpisode => row.episodeNo !== null)
    .sort((left, right) => left.episodeNo - right.episodeNo);

// ---- ranking borders (sekai-api) ----

/** The ranks the event layer charts. */
export const borderRanks = [10, 100, 1000, 5000] as const;

export type RankingPoint = { readonly at: number; readonly score: number };

/** Unwraps sekai-api's `{ status, data }` envelopes. */
const unwrap = (value: unknown): unknown => {
  let payload = value;
  let envelope = obj(payload);
  while (envelope && typeof envelope.status === "string" && "data" in envelope) {
    payload = envelope.data;
    envelope = obj(payload);
  }
  return payload;
};

/**
 * The points of a `/event/{id}/rankings/graph` response, by time; a time seen twice keeps the
 * higher score.
 */
export const toRankingPoints = (payload: unknown): RankingPoint[] => {
  const data = unwrap(payload);
  const rows = Array.isArray(data) ? objs(data) : objs(obj(data)?.eventRankings);
  const byTime = new Map<number, number>();
  for (const row of rows) {
    const at = Date.parse(str(row.timestamp) ?? "");
    const score = num(row.score);
    if (!Number.isFinite(at) || score === null || score < 0) continue;
    byTime.set(at, Math.max(byTime.get(at) ?? 0, score));
  }
  return [...byTime.entries()]
    .sort(([left], [right]) => left - right)
    .map(([at, score]) => ({ at, score }));
};

const HOUR_MS = 3_600_000;

/**
 * Points gained per hour over the last hour of data (the point nearest an hour before the latest,
 * at least 30 minutes back), or null without such a point.
 */
export const speedPerHour = (points: readonly RankingPoint[]): number | null => {
  const last = points.at(-1);
  if (!last) return null;
  let base: RankingPoint | null = null;
  for (const point of points) {
    const age = last.at - point.at;
    if (age < HOUR_MS / 2) break;
    if (base === null || Math.abs(age - HOUR_MS) < Math.abs(last.at - base.at - HOUR_MS)) {
      base = point;
    }
  }
  if (base === null) return null;
  return ((last.score - base.score) * HOUR_MS) / (last.at - base.at);
};

/** At most `count` points, evenly spread, always keeping the first and the last. */
export const thinPoints = (points: readonly RankingPoint[], count: number): RankingPoint[] => {
  if (points.length <= count || count < 2) return [...points];
  const step = (points.length - 1) / (count - 1);
  return Array.from({ length: count }, (_, index) => points[Math.round(index * step)]);
};
