/**
 * Pages whose server load passes `?spoiler=true` on to the API. The setting
 * lives in localStorage, which the server cannot read, so the URL carries it.
 * Only `true` is written: with spoiler mode off the URL stays canonical, so a
 * shared cache keeps one variant per page.
 */
export const SPOILER_QUERY_ROUTE_IDS: ReadonlySet<string> = new Set([
  "/",
  "/character/[region]/[id]",
  "/costume/[region]/[id]",
  "/costumes/[region]",
  "/music/[region]/[id]",
  "/stamps/[region]",
  "/unit/[region]/[unit]",
  "/virtual-live/[region]/[id]"
]);

export const isSpoilerQueryRoute = (routeId: string | null | undefined): boolean =>
  routeId !== null && routeId !== undefined && SPOILER_QUERY_ROUTE_IDS.has(routeId);

export const readSpoilerQuery = (searchParams: Pick<URLSearchParams, "get">): boolean =>
  searchParams.get("spoiler") === "true";

/** Returns the URL with `spoiler=true` when spoiler is on, and without the parameter otherwise. */
export const withSpoilerQuery = (url: Pick<URL, "href">, spoiler: boolean): URL => {
  const next = new URL(url.href);
  if (spoiler) {
    next.searchParams.set("spoiler", "true");
  } else {
    next.searchParams.delete("spoiler");
  }
  return next;
};

/**
 * Returns where a spoiler-aware page should be instead, or null when it is not
 * one or its URL already matches the setting. Any `spoiler` value other than
 * the one the setting writes counts as a mismatch, so the URL ends up canonical.
 */
export const getSpoilerQueryTarget = (
  url: { readonly href: string; readonly searchParams: Pick<URLSearchParams, "getAll"> },
  routeId: string | null | undefined,
  spoiler: boolean
): URL | null => {
  if (!isSpoilerQueryRoute(routeId)) return null;
  const values = url.searchParams.getAll("spoiler");
  const matches = spoiler ? values.length === 1 && values[0] === "true" : values.length === 0;
  return matches ? null : withSpoilerQuery(url, spoiler);
};
