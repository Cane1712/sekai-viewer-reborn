import {
  eventPhase,
  objs,
  toEventSummary,
  type EventSummary,
  type MasterApi,
  type Region
} from "@platform/sekai-domain";

/** The released events that started last, newest first. */
export const latestEvents = async (api: MasterApi, region: Region): Promise<EventSummary[]> => {
  const list = await api.get(`events/${region}/list`, {
    page: 1,
    page_size: 4,
    sort_by: "startAt",
    sort_order: "desc"
  });
  return objs(list.items)
    .map(toEventSummary)
    .filter((event): event is EventSummary => event !== null);
};

/** Of events newest first: the one running (or being tallied) at `now`, else the latest started. */
export const findHeroEvent = (
  events: readonly EventSummary[],
  now: number
): { readonly current: EventSummary | null; readonly latest: EventSummary | null } => {
  const started = events.filter((event) => eventPhase(event, now) !== "upcoming");
  const current =
    started.find((event) => {
      const phase = eventPhase(event, now);
      return phase === "ongoing" || phase === "aggregating";
    }) ?? null;
  return { current, latest: current ? null : (started[0] ?? null) };
};
