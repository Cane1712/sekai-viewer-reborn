import {
  getEventsByRegionByIdBonuses,
  getEventsByRegionCurrent,
  getEventsByRegionList
} from "@platform/sekai-master-api-sdk";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { fetchRemainingPages, readTotalPages } from "#classic/server/paged-requests.js";
import type { RequestHandler } from "./$types";

type Row = Record<string, unknown>;
const asObject = (value: unknown): Row | null =>
  value !== null && typeof value === "object" && !Array.isArray(value) ? (value as Row) : null;
const asNumber = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;
const asString = (value: unknown): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;
const rowsOf = (list: unknown): Row[] =>
  Array.isArray(list)
    ? list.flatMap((item): Row[] => {
        const row = asObject(item);
        return row ? [row] : [];
      })
    : [];
const itemsOf = (payload: unknown): Row[] => rowsOf(asObject(payload)?.items);

const PAGE_SIZE = 100;
const MAX_EVENT_PAGES = 20;

/** The current-event endpoint's answer between events (not a failure). */
const isNoCurrentEvent = (response: { error?: unknown; response?: { status: number } }) =>
  response.response?.status === 404 &&
  asObject(asObject(response.error)?.error)?.code === "EVENT_NOT_FOUND";

/**
 * Released events, newest first, as `{ id, name }`, plus the current event. `complete` is false
 * when the current event could not be read.
 */
const listEvents = async (baseUrl: string, region: string) => {
  const fetchPage = async (page: number) => {
    const response = await getEventsByRegionList({
      baseUrl,
      path: { region },
      query: { page, page_size: PAGE_SIZE, sort_by: "id", sort_order: "desc", spoiler: false }
    });
    if (response.error || !response.data) throw new Error("Failed to load events.");
    return response.data;
  };
  const [first, current] = await Promise.all([
    fetchPage(1),
    getEventsByRegionCurrent({ baseUrl, path: { region } }).catch(() => null)
  ]);
  const totalPages = readTotalPages(asObject(asObject(first)?.pagination)?.total_pages) ?? 1;
  const rest = await fetchRemainingPages(totalPages, MAX_EVENT_PAGES, fetchPage);
  const events = [first, ...rest].flatMap(itemsOf).flatMap((event) => {
    const id = asNumber(event.id);
    return id === null ? [] : [{ id, name: asString(event.name) ?? `#${id}` }];
  });
  const complete = current !== null && (!current.error || isNoCurrentEvent(current));
  return {
    body: { events, currentId: asNumber(asObject(current?.data)?.id) },
    complete
  };
};

/** The event's 50% bonus: its attribute, characters and support units. */
const eventBonus = async (baseUrl: string, region: string, eventId: number) => {
  const response = await getEventsByRegionByIdBonuses({
    baseUrl,
    path: { region, id: String(eventId) }
  });
  if (response.error || !response.data) throw new Error("Failed to load event bonuses.");
  const bonuses = rowsOf(asObject(response.data)?.eventDeckBonuses).filter(
    (bonus) => asNumber(bonus.bonusRate) === 50 && asString(bonus.cardAttr)
  );
  const characterIds = [
    ...new Set(bonuses.flatMap((bonus) => asNumber(bonus.gameCharacterId) ?? []))
  ];
  const supportUnits = [
    ...new Set(
      bonuses
        .filter((bonus) => (asNumber(bonus.gameCharacterId) ?? 0) >= 21)
        .flatMap((bonus) => asString(bonus.unit) ?? [])
    )
  ];
  return {
    attr: bonuses.length > 0 ? asString(bonuses[0].cardAttr) : null,
    characterIds,
    supportUnits
  };
};

export const GET: RequestHandler = async ({ params, url }) => {
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const eventParam = url.searchParams.get("event");

  try {
    if (eventParam === null) {
      const { body, complete } = await listEvents(baseUrl, region);
      return Response.json(body, {
        headers: { "cache-control": complete ? "public, max-age=300" : "private, no-store" }
      });
    }
    return Response.json(await eventBonus(baseUrl, region, parsePositivePage(eventParam)));
  } catch {
    return Response.json(
      { error: true },
      { status: 500, headers: { "cache-control": "private, no-store" } }
    );
  }
};
