import {
  num,
  obj,
  objs,
  str,
  time,
  type MasterApi,
  type Query,
  type Region
} from "@platform/sekai-domain";
import { listSpoiler } from "../api.js";

/** An event as lists show it. */
export type EventRow = {
  readonly id: number;
  readonly name: string;
  readonly eventType: string | null;
  /** Unit code of a unit event; "none" for a mixed event. */
  readonly unit: string | null;
  readonly assetBundleName: string | null;
  readonly startAt: number | null;
  readonly aggregateAt: number | null;
  readonly closedAt: number | null;
  /** The character on the event's banner. */
  readonly bannerCharacterId: number | null;
};

export const toEventRow = (value: unknown): EventRow | null => {
  const raw = obj(value);
  const id = num(raw?.id);
  if (!raw || id === null) return null;
  return {
    id,
    name: str(raw.name) ?? "",
    eventType: str(raw.eventType),
    // Lists give the unit's code; an event's own record gives the unit (`{ unit, unitName }`).
    unit: str(raw.unit) ?? str(obj(raw.unit)?.unit),
    assetBundleName: str(raw.assetbundleName),
    startAt: time(raw.startAt),
    aggregateAt: time(raw.aggregateAt),
    closedAt: time(raw.closedAt),
    bannerCharacterId: num(raw.bannerGameCharacterId)
  };
};

export { eventDays, isOngoing } from "#lib/views/library/event-time.js";

export type EventQuery = {
  readonly page?: number;
  readonly pageSize?: number;
  readonly name?: string;
  readonly unit?: readonly string[];
  readonly eventType?: readonly string[];
  /** The deck bonus attribute (`attr`): events whose bonus covers it. */
  readonly attr?: string;
  readonly sortBy?: "startAt" | "id";
  readonly sortOrder?: "asc" | "desc";
};

export type ListPage<T> = {
  readonly items: T[];
  readonly total: number;
  readonly hasNext: boolean;
  readonly page: number;
};

const csv = (values: readonly string[] | undefined): string | undefined =>
  values && values.length > 0 ? values.join(",") : undefined;

/** Reads a list response of the master API with `read` for each item. */
export const toListPage = <T>(
  body: Record<string, unknown>,
  read: (value: unknown) => T | null
) => {
  const pagination = obj(body.pagination);
  return {
    items: objs(body.items)
      .map(read)
      .filter((item): item is T => item !== null),
    total: num(pagination?.total) ?? 0,
    hasNext: pagination?.has_next === true,
    page: num(pagination?.page) ?? 1
  } satisfies ListPage<T>;
};

/** The kinds the master API's search covers (`search.ts`). */
export type SearchKind = "musics" | "cards" | "events";

/**
 * A page of a kind's list (`{kind}/{region}/list` with `params`), or, when `name` is set, the
 * same page of its cross-language search (`search.ts`): the list's filters and sort, with names
 * matched in every server's language.
 */
export const fetchKindPage = async <T>(
  api: MasterApi,
  region: Region,
  kind: SearchKind,
  { name, ...params }: Query & { readonly name?: string | undefined },
  read: (value: unknown) => T | null
): Promise<ListPage<T>> =>
  name
    ? toListPage(
        obj(
          (
            await api.get(`search/${region}`, {
              ...params,
              // The search's `type` is the kind; the card list's own `type` is `cardType` there.
              ...(kind === "cards" && { type: undefined, cardType: params.type }),
              q: name,
              type: kind
            })
          )[kind]
        ) ?? {},
        read
      )
    : toListPage(await api.get(`${kind}/${region}/list`, params), read);

export const fetchEventPage = async (
  api: MasterApi,
  region: Region,
  query: EventQuery = {}
): Promise<ListPage<EventRow>> =>
  fetchKindPage(
    api,
    region,
    "events",
    {
      page: query.page ?? 1,
      page_size: query.pageSize ?? 50,
      name: query.name || undefined,
      unit: csv(query.unit),
      event_type: csv(query.eventType),
      attr: query.attr || undefined,
      spoiler: listSpoiler(),
      sort_by: query.sortBy ?? "startAt",
      sort_order: query.sortOrder ?? "desc"
    },
    toEventRow
  );

/** Every page of a list (the API serves at most 100 items a page), fetched side by side. */
export const fetchAllPages = async <T>(
  fetchPage: (page: number) => Promise<ListPage<T>>
): Promise<T[]> => {
  const first = await fetchPage(1);
  const pages = Math.ceil(first.total / Math.max(1, first.items.length));
  if (!first.hasNext || !Number.isFinite(pages)) return first.items;
  const rest = await Promise.all(
    Array.from({ length: Math.min(pages, 30) - 1 }, (_, index) => fetchPage(index + 2))
  );
  return [first, ...rest].flatMap((page) => page.items);
};

/** All of a region's events, newest first. */
export const fetchAllEvents = (api: MasterApi, region: Region): Promise<EventRow[]> =>
  fetchAllPages((page) => fetchEventPage(api, region, { page, pageSize: 100 }));

/** The character IDs that give an event's bonus. */
export const fetchEventBonusCharacters = async (
  api: MasterApi,
  region: Region,
  eventId: number
): Promise<number[]> => {
  const body = await api.get(`events/${region}/${eventId}/bonuses`);
  return [
    ...new Set(
      objs(body.eventDeckBonuses)
        .map((bonus) => num(bonus.gameCharacterId))
        .filter((id): id is number => id !== null)
    )
  ];
};
