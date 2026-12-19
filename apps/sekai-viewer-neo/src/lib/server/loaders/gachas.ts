import {
  buildGachaPool,
  crystalsPerPull,
  exchangeCostFromSummary,
  gachaKind,
  gachaStatus,
  guaranteeLevel,
  num,
  obj,
  objs,
  shareBelow,
  str,
  time,
  toCard,
  toGacha,
  toGachaCardMeta,
  toGachaListItem,
  type GachaCardMeta,
  type GachaListItem,
  type GachaStatus,
  type MasterApi,
  type Region
} from "@platform/sekai-domain";
import { error } from "@sveltejs/kit";
import { optional } from "#lib/server/api.js";

export type GachaListEntry = GachaListItem & { readonly status: GachaStatus };

export type GachaListQuery = {
  readonly page?: number;
  readonly pageSize?: number;
  /** Only gachas open now, not open yet, or closed. */
  readonly status?: GachaStatus;
};

export type GachaPage = {
  readonly items: GachaListEntry[];
  readonly total: number;
  readonly hasNext: boolean;
  readonly page: number;
};

const toEntries = (items: unknown, now: number): GachaListEntry[] =>
  objs(items)
    .map(toGachaListItem)
    .filter((item): item is GachaListItem => item !== null)
    .map((item) => ({ ...item, status: gachaStatus(item.startAt, item.endAt, now) }));

/**
 * One page of a region's gachas, newest first. The API filters `ongoing` itself. `upcoming`
 * reads the newest 100 gachas (spoilers included) and lists those not open yet, soonest first,
 * on one page. `ended` filters each API page, so a page can hold fewer than `pageSize` items
 * (`hasNext` still says whether more pages exist).
 */
export const fetchGachaPage = async (
  api: MasterApi,
  region: Region,
  query: GachaListQuery = {},
  now: number = Date.now()
): Promise<GachaPage> => {
  const page = query.page ?? 1;
  const pageSize = query.pageSize ?? 30;
  if (query.status === "upcoming") {
    const body = await api.get(`gachas/${region}/list`, {
      page: 1,
      page_size: 100,
      spoiler: true,
      sort_by: "startAt",
      sort_order: "desc"
    });
    const items = toEntries(body.items, now)
      .filter((item) => item.status === "upcoming")
      .sort((a, b) => (a.startAt ?? 0) - (b.startAt ?? 0));
    return { items, total: items.length, hasNext: false, page: 1 };
  }
  const body = await api.get(`gachas/${region}/list`, {
    page,
    page_size: pageSize,
    ongoing: query.status === "ongoing" || undefined,
    sort_by: "startAt",
    sort_order: "desc"
  });
  const pagination = obj(body.pagination);
  const items = toEntries(body.items, now).filter(
    (item) => query.status === undefined || item.status === query.status
  );
  return {
    items,
    total: num(pagination?.total) ?? items.length,
    hasNext: pagination?.has_next === true,
    page: num(pagination?.page) ?? page
  };
};

const BATCH_SIZE = 100;
const PICKUP_DETAILS = 6;

/** The pool's cards (rarity, attribute, art, character), in batches of 100. */
export const fetchCardMeta = async (
  api: MasterApi,
  region: Region,
  ids: readonly number[]
): Promise<Map<number, GachaCardMeta>> => {
  const chunks = Array.from({ length: Math.ceil(ids.length / BATCH_SIZE) }, (_, index) =>
    ids.slice(index * BATCH_SIZE, (index + 1) * BATCH_SIZE)
  );
  const bodies = await Promise.all(
    chunks.map((chunk) =>
      optional(() => api.get(`cards/${region}/batch`, { ids: chunk.join(",") }))
    )
  );
  const meta = new Map<number, GachaCardMeta>();
  for (const body of bodies) {
    for (const item of objs(body?.items)) {
      const card = toGachaCardMeta(item);
      if (card) meta.set(card.id, card);
    }
  }
  return meta;
};

type PickupFacts = {
  readonly supplyType: string | null;
  readonly events: readonly {
    readonly id: number;
    readonly name: string;
    readonly assetBundleName: string | null;
    readonly startAt: number | null;
    readonly endAt: number | null;
  }[];
};

/** A pick-up card's supply type and events, for the gacha's kind and its event. */
const fetchPickupFacts = async (
  api: MasterApi,
  region: Region,
  id: number
): Promise<PickupFacts | null> => {
  const detail = await optional(() => api.get(`cards/${region}/${id}/detail`));
  if (!detail) return null;
  return {
    supplyType: toCard(detail.card)?.supplyType ?? null,
    events: objs(detail.events)
      .map((entry) => {
        const event = obj(entry.event);
        const eventId = num(entry.eventId) ?? num(event?.id);
        return eventId === null
          ? null
          : {
              id: eventId,
              name: str(event?.name) ?? "",
              assetBundleName: str(event?.assetbundleName),
              startAt: time(event?.startAt),
              endAt: time(event?.aggregateAt) ?? time(event?.closedAt)
            };
      })
      .filter((event) => event !== null)
  };
};

/** A gacha with its pool, rates, costs and related event: what its layer and pool show. */
export const loadGacha = async (api: MasterApi, region: Region, id: number) => {
  const gacha = toGacha(await api.get(`gachas/${region}/${id}`));
  if (gacha === null) error(404, "Not found");

  const ids = [...new Set([...gacha.pool.map((entry) => entry.cardId), ...gacha.pickupIds])];
  const [meta, facts] = await Promise.all([
    fetchCardMeta(api, region, ids),
    Promise.all(
      gacha.pickupIds
        .slice(0, PICKUP_DETAILS)
        .map((cardId) => fetchPickupFacts(api, region, cardId))
    )
  ]);

  const level = guaranteeLevel(gacha.behaviors);
  const pool = buildGachaPool(gacha.pool, meta, gacha.rates, gacha.pickupIds, level);
  const known = facts.filter((fact): fact is PickupFacts => fact !== null);

  // The event of the pick-up cards that runs while the gacha does.
  const event =
    known
      .flatMap((fact) => fact.events)
      .find(
        (item) =>
          item.startAt !== null &&
          item.endAt !== null &&
          (gacha.endAt === null || item.startAt < gacha.endAt) &&
          (gacha.startAt === null || item.endAt > gacha.startAt)
      ) ?? null;

  const inPool = new Map(pool.cards.map((card) => [card.id, card]));
  const pickups = gacha.pickupIds
    .map((cardId) => {
      const card = inPool.get(cardId);
      if (card) return card;
      const info = meta.get(cardId);
      return info ? { ...info, chance: null } : null;
    })
    .filter((card) => card !== null);

  return {
    region,
    gacha: {
      id: gacha.id,
      name: gacha.name,
      gachaType: gacha.gachaType,
      assetBundleName: gacha.assetBundleName,
      startAt: gacha.startAt,
      endAt: gacha.endAt
    },
    kind: gachaKind(
      gacha.gachaType,
      known.map((fact) => fact.supplyType).filter((type): type is string => type !== null)
    ),
    behaviors: gacha.behaviors,
    pool,
    pickups,
    guarantee: level > 0 ? { level, below: shareBelow(pool.shares, level) } : null,
    crystalsPerPull: crystalsPerPull(gacha.behaviors),
    exchange: gacha.ceilItemId === null ? null : { cost: exchangeCostFromSummary(gacha.summary) },
    event
  };
};

export type GachaData = Awaited<ReturnType<typeof loadGacha>>;
export type GachaPoolCard = GachaData["pool"]["cards"][number];
