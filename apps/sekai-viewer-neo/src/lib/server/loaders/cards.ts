import {
  canTrain,
  num,
  obj,
  objs,
  str,
  time,
  toCard,
  toCardEpisodes,
  toCardPowers,
  toTrainingBonus,
  toVirtualLiveListItem,
  type Card,
  type MasterApi,
  type Region,
  type VirtualLiveListItem
} from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";
import { detailRange, sideStories, type CardDetailRange } from "#lib/local/card-detail.js";
import { listSpoiler, optional } from "#lib/server/api.js";
import { toEventRow, toListPage, type EventRow, type ListPage } from "./events-list.js";

/** A card as lists show it. */
export type CardListItem = Pick<
  Card,
  | "id"
  | "prefix"
  | "assetBundleName"
  | "attr"
  | "rarity"
  | "initialTrained"
  | "characterId"
  | "releaseAt"
> & { readonly skillKind: string | null; readonly supportUnit: string | null };

export const toCardListItem = (card: Card): CardListItem => ({
  id: card.id,
  prefix: card.prefix,
  assetBundleName: card.assetBundleName,
  attr: card.attr,
  rarity: card.rarity,
  initialTrained: card.initialTrained,
  characterId: card.characterId,
  releaseAt: card.releaseAt,
  skillKind: card.skill?.kind ?? null,
  supportUnit: card.supportUnit
});

export type CardQuery = {
  readonly page?: number;
  readonly pageSize?: number;
  readonly character?: readonly number[];
  readonly attr?: readonly string[];
  readonly rarity?: readonly string[];
  readonly unit?: readonly string[];
  readonly skill?: readonly string[];
  readonly name?: string;
  readonly sortBy?: "releaseAt" | "id";
  readonly sortOrder?: "asc" | "desc";
  /** Unreleased cards too, whatever the visitor chose (for responses shared by everyone). */
  readonly spoiler?: true;
};

export type CardPage = {
  readonly items: CardListItem[];
  readonly total: number;
  readonly hasNext: boolean;
  readonly page: number;
};

const csv = (values: readonly (string | number)[] | undefined): string | undefined =>
  values && values.length > 0 ? values.join(",") : undefined;

/** One page of a region's cards, filtered and sorted by the master API. */
export const fetchCardPage = async (
  api: MasterApi,
  region: Region,
  query: CardQuery = {}
): Promise<CardPage> => {
  const body = await api.get(`cards/${region}/list`, {
    page: query.page ?? 1,
    page_size: query.pageSize ?? 60,
    character: csv(query.character),
    attr: csv(query.attr),
    rarity: csv(query.rarity),
    unit: csv(query.unit),
    skill: csv(query.skill),
    name: query.name || undefined,
    spoiler: query.spoiler ?? listSpoiler(),
    sort_by: query.sortBy ?? "releaseAt",
    sort_order: query.sortOrder ?? "desc"
  });
  const pagination = obj(body.pagination);
  return {
    items: objs(body.items)
      .map(toCard)
      .filter((card): card is Card => card !== null)
      .map(toCardListItem),
    total: num(pagination?.total) ?? 0,
    hasNext: pagination?.has_next === true,
    page: num(pagination?.page) ?? 1
  };
};

export type CardStats = {
  readonly level: number;
  readonly performance: number;
  readonly technique: number;
  readonly stamina: number;
  readonly total: number;
};

type Stats = { performance: number; technique: number; stamina: number };

const sum = (stats: Stats): number => stats.performance + stats.technique + stats.stamina;

/** What each master rank (1, 2, …) adds to a card of `rarity`, in rank order. */
export const fetchMasterRankBonuses = async (
  api: MasterApi,
  region: Region,
  rarity: string | null
): Promise<Stats[]> => {
  if (rarity === null) return [];
  const body = await api.get(`masterLessons/${region}/list`, { page_size: 100 });
  return objs(body.items)
    .filter((lesson) => lesson.cardRarityType === rarity && (num(lesson.masterRank) ?? 0) > 0)
    .sort((a, b) => (num(a.masterRank) ?? 0) - (num(b.masterRank) ?? 0))
    .map((lesson) => ({
      performance: num(lesson.power1BonusFixed) ?? 0,
      technique: num(lesson.power2BonusFixed) ?? 0,
      stamina: num(lesson.power3BonusFixed) ?? 0
    }));
};

/** One card with everything its layer and page show. */
export const loadCardDetail = async (api: MasterApi, region: Region, id: number) => {
  const detail = await api.get(`cards/${region}/${id}/detail`);
  const card = toCard(detail.card);
  if (card === null) error(404, "Not found");

  const powers = toCardPowers(detail.params);
  const episodes = toCardEpisodes(detail.episodes);
  const trainingBonus = canTrain(card.rarity) ? toTrainingBonus(detail.params) : null;
  const top = powers.at(-1);
  const bonus = episodes.reduce(
    (total, episode) => ({
      performance: total.performance + episode.bonus.performance,
      technique: total.technique + episode.bonus.technique,
      stamina: total.stamina + episode.bonus.stamina
    }),
    trainingBonus ?? { performance: 0, technique: 0, stamina: 0 }
  );
  // Power at the highest level, trained and with both side stories read.
  const max: CardStats | null = top
    ? (() => {
        const stats = {
          performance: top.performance + bonus.performance,
          technique: top.technique + bonus.technique,
          stamina: top.stamina + bonus.stamina
        };
        return { level: top.level, ...stats, total: sum(stats) };
      })()
    : null;

  const gachas = toCardGachas(detail.gachas);
  const pickUps = gachas.map((gacha) => gacha.id);
  const [{ events, virtualLives }, otherGachas, masterRankBonuses] = await Promise.all([
    loadCardEvents(api, region, detail.events),
    optional(() => fetchCardGachaPage(api, region, id, 1, pickUps)),
    optional(() => fetchMasterRankBonuses(api, region, card.rarity))
  ]);

  return {
    region,
    card,
    max,
    powers,
    episodes,
    trainingBonus,
    masterRankBonuses: masterRankBonuses ?? [],
    events,
    gachas,
    otherGachas,
    virtualLives
  };
};

/** What the owned sheet needs of a card: how it looks in a list and what its copy can be. */
export type CardOwnInfo = {
  readonly card: CardListItem;
  readonly range: CardDetailRange;
  /** Its side stories in reading order. */
  readonly stories: readonly { readonly id: number; readonly part: string | null }[];
};

/** One card for the owned sheet (the card list's Owned mark). */
export const loadCardOwnInfo = async (
  api: MasterApi,
  region: Region,
  id: number
): Promise<CardOwnInfo> => {
  const detail = await api.get(`cards/${region}/${id}/detail`);
  const card = toCard(detail.card);
  if (card === null) error(404, "Not found");
  const stories = sideStories(toCardEpisodes(detail.episodes)).map((episode) => ({
    id: episode.id,
    part: episode.part
  }));
  return {
    card: toCardListItem(card),
    range: detailRange({
      powerTop: toCardPowers(detail.params).at(-1)?.level,
      maxLevel: card.maxLevel,
      trainable: canTrain(card.rarity),
      skillMaxLevel: card.skill?.maxLevel,
      stories: stories.length
    }),
    stories
  };
};

/** A gacha that picks the card up, as the card layer lists it. */
export type CardGacha = {
  readonly id: number;
  readonly name: string;
  readonly startAt: number | null;
};

const newestFirst = (a: { startAt: number | null }, b: { startAt: number | null }): number =>
  (b.startAt ?? 0) - (a.startAt ?? 0);

const toCardGacha = (value: unknown): CardGacha | null => {
  const gacha = obj(value);
  const id = num(gacha?.id);
  return id === null ? null : { id, name: str(gacha?.name) ?? "", startAt: time(gacha?.startAt) };
};

/** The detail's gachas (those that pick the card up), newest first. */
export const toCardGachas = (value: unknown): CardGacha[] =>
  objs(value)
    .map(toCardGacha)
    .filter((gacha) => gacha !== null)
    .sort(newestFirst);

/** How many gachas "Also in" adds at a time. */
export const CARD_GACHA_PAGE_SIZE = 10;

/**
 * A page of the other gachas the card can be pulled from: every gacha whose pool or pick-ups hold
 * it (`gachas/<region>/list?card_id=`), newest first, without `pickUps`, which the layer lists
 * apart. The pick-ups are on the API's pages too, so they come off its total.
 */
export const fetchCardGachaPage = async (
  api: MasterApi,
  region: Region,
  cardId: number,
  page: number,
  pickUps: readonly number[]
): Promise<ListPage<CardGacha>> => {
  const list = toListPage(
    await api.get(`gachas/${region}/list`, {
      card_id: String(cardId),
      page,
      page_size: CARD_GACHA_PAGE_SIZE,
      sort_by: "startAt",
      sort_order: "desc"
    }),
    toCardGacha
  );
  const skip = new Set(pickUps);
  return {
    ...list,
    items: list.items.filter((gacha) => !skip.has(gacha.id)),
    total: Math.max(0, list.total - skip.size)
  };
};

/**
 * The card's events (the detail's `eventCards` rows) as list rows, and their virtual lives. Each
 * event is read once more (`events/<region>/<id>`, a small record) for its unit and the summary of
 * its virtual live (`events.virtualLiveId`); when that read fails, the row keeps the detail's
 * summary and the event shows no virtual live.
 */
export const loadCardEvents = async (
  api: MasterApi,
  region: Region,
  rows: unknown
): Promise<{ events: EventRow[]; virtualLives: VirtualLiveListItem[] }> => {
  const summaries = objs(rows)
    .map((row) => {
      const event = obj(row.event);
      const id = num(row.eventId) ?? num(event?.id);
      return id === null ? null : { id, event };
    })
    .filter((row) => row !== null)
    .filter((row, index, all) => all.findIndex((other) => other.id === row.id) === index);
  const full = await Promise.all(
    summaries.map(({ id }) => optional(() => api.get(`events/${region}/${id}`)))
  );
  const events = summaries
    .map(({ id, event }, index) => toEventRow(full[index] ?? { ...event, id }))
    .filter((event) => event !== null)
    .sort(newestFirst);
  const virtualLives = full
    .map((event) => toVirtualLiveListItem(event?.virtualLive))
    .filter((live) => live !== null)
    .filter((live, index, all) => all.findIndex((other) => other.id === live.id) === index)
    .sort(newestFirst);
  return { events, virtualLives };
};

export type CardDetailData = Awaited<ReturnType<typeof loadCardDetail>>;
