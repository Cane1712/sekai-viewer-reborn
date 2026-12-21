import type { MasterApi, Region } from "@platform/sekai-domain";
import { optional } from "../api.js";
import { fetchEventPage, toEventRow, type EventRow } from "./events-list.js";
import { rankingRegions } from "./events.js";

// Event › Ranking › Compare: the events whose cutoffs can be laid over this one's.

/** An event that has begun, with the times its cutoffs are measured from and to. */
export type CompareEvent = {
  readonly id: number;
  readonly name: string;
  readonly eventType: string | null;
  /** Unit code of a unit event; "none" for a mixed event. */
  readonly unit: string | null;
  readonly startAt: number;
  /** When the ranking closes (the aggregate time). */
  readonly endAt: number;
};

/** The most events a list answers with. */
export const COMPARE_LIST_SIZE = 8;

export type CompareQuery =
  /** These events, in this order (the ones in the URL). */
  | { readonly ids: readonly number[] }
  /** Events like this one: the same type (and unit, for a unit event), newest first. */
  | { readonly like: number }
  /** Events whose name has this text, newest first. */
  | { readonly q: string };

export const toCompareEvent = (row: EventRow | null): CompareEvent | null => {
  const endAt = row?.aggregateAt ?? row?.closedAt ?? null;
  if (!row || row.startAt === null || endAt === null) return null;
  return {
    id: row.id,
    name: row.name,
    eventType: row.eventType,
    unit: row.unit,
    startAt: row.startAt,
    endAt
  };
};

const fetchOne = async (api: MasterApi, region: Region, id: number): Promise<CompareEvent | null> =>
  toCompareEvent(toEventRow(await optional(() => api.get(`events/${region}/${id}`))));

/** Events that have begun, without `exclude`, the first `COMPARE_LIST_SIZE`. */
const begun = (
  rows: readonly EventRow[],
  now: number,
  exclude: ReadonlySet<number>
): CompareEvent[] =>
  rows
    .map(toCompareEvent)
    .filter((event) => event !== null && event.startAt <= now && !exclude.has(event.id))
    .filter((event, index, all) => all.findIndex((other) => other?.id === event?.id) === index)
    .slice(0, COMPARE_LIST_SIZE) as CompareEvent[];

/**
 * The events a comparison asks for; none in a region without rankings. "Like" an event fills up
 * with events of the same type when its unit has too few.
 */
export const loadCompareEvents = async (
  api: MasterApi,
  region: Region,
  query: CompareQuery,
  now: number
): Promise<CompareEvent[]> => {
  if (!rankingRegions.includes(region)) return [];
  if ("ids" in query) {
    const events = await Promise.all(query.ids.map((id) => fetchOne(api, region, id)));
    return events.filter((event) => event !== null);
  }
  if ("q" in query) {
    const page = await fetchEventPage(api, region, { name: query.q, pageSize: 30 });
    return begun(page.items, now, new Set());
  }
  const base = await fetchOne(api, region, query.like);
  if (!base) return [];
  const exclude = new Set([base.id]);
  const eventType = base.eventType ? [base.eventType] : undefined;
  const unit = base.unit && base.unit !== "none" ? [base.unit] : undefined;
  const sameUnit = await fetchEventPage(api, region, { eventType, unit, pageSize: 30 });
  const found = begun(sameUnit.items, now, exclude);
  if (found.length >= COMPARE_LIST_SIZE || !unit) return found;
  const sameType = await fetchEventPage(api, region, { eventType, pageSize: 30 });
  return begun([...sameUnit.items, ...sameType.items], now, exclude);
};
