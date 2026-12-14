/**
 * The event detail page keeps its open tab in the address as `?tab=`, so Back and Forward from
 * a card or song return to the tab it was opened from, and a reload or shared link opens the
 * same tab. Overview is never written, so the page's canonical URL stays without the parameter.
 */
export const EVENT_DETAIL_TABS = ["overview", "cards", "musics", "rewards"] as const;

export type EventDetailTab = (typeof EVENT_DETAIL_TABS)[number];

export const EVENT_DETAIL_TAB_PARAM = "tab";

export const DEFAULT_EVENT_DETAIL_TAB: EventDetailTab = "overview";

const isEventDetailTab = (value: string): value is EventDetailTab =>
  (EVENT_DETAIL_TABS as readonly string[]).includes(value);

/** The tab the URL names; Overview when it names none, an unknown one, or more than one. */
export const readEventDetailTab = (
  searchParams: Pick<URLSearchParams, "getAll">
): EventDetailTab => {
  const values = searchParams.getAll(EVENT_DETAIL_TAB_PARAM);
  return values.length === 1 && isEventDetailTab(values[0]!) ? values[0] : DEFAULT_EVENT_DETAIL_TAB;
};

/** Returns the URL for `tab`: without the parameter for Overview, else with it. */
export const withEventDetailTab = (url: Pick<URL, "href">, tab: EventDetailTab): URL => {
  const next = new URL(url.href);
  next.searchParams.delete(EVENT_DETAIL_TAB_PARAM);
  if (tab !== DEFAULT_EVENT_DETAIL_TAB) next.searchParams.set(EVENT_DETAIL_TAB_PARAM, tab);
  return next;
};
