import { supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
import { DEFAULT_REGION } from "#lib/i18n/region.js";
import { getSpoilerQueryTarget } from "#lib/spoiler-query.js";

/**
 * Pages whose server output depends on a region that is not in their path. The server never
 * reads the saved region (a cookie), so the URL carries it as `?region=`: each URL renders the
 * same for every visitor and can be cached. The default region is never written, so its URL
 * stays canonical. Every other page takes its region from the `[region]` path segment.
 */
export const REGION_QUERY_ROUTE_IDS: ReadonlySet<string> = new Set(["/"]);

export const REGION_QUERY_PARAM = "region";

export const isRegionQueryRoute = (routeId: string | null | undefined): boolean =>
  routeId !== null && routeId !== undefined && REGION_QUERY_ROUTE_IDS.has(routeId);

const parseRegion = (value: string | null): SupportedRegion | null =>
  value !== null && supportedRegions.includes(value as SupportedRegion)
    ? (value as SupportedRegion)
    : null;

/** The URL's `region` parameter when it names a supported region, else `null`. */
export const parseRegionQuery = (
  searchParams: Pick<URLSearchParams, "getAll">
): SupportedRegion | null => {
  const values = searchParams.getAll(REGION_QUERY_PARAM);
  return values.length === 1 ? parseRegion(values[0]!) : null;
};

/** The region a page renders: its valid `region` parameter, else `DEFAULT_REGION`. */
export const readRegionQuery = (searchParams: Pick<URLSearchParams, "getAll">): SupportedRegion =>
  parseRegionQuery(searchParams) ?? DEFAULT_REGION;

/**
 * Returns the URL for `region`: without the parameter for the default region, else with it.
 * The parameters stay in one order, `region` before `spoiler`, so one state has one URL (and
 * one cache entry); the inline script in `src/app.html` builds the same order.
 */
export const withRegionQuery = (url: Pick<URL, "href">, region: SupportedRegion): URL => {
  const next = new URL(url.href);
  const spoiler = next.searchParams.getAll("spoiler");
  next.searchParams.delete(REGION_QUERY_PARAM);
  next.searchParams.delete("spoiler");
  if (region !== DEFAULT_REGION) next.searchParams.set(REGION_QUERY_PARAM, region);
  for (const value of spoiler) next.searchParams.append("spoiler", value);
  return next;
};

/** The path and query of `withRegionQuery`, for links. */
export const getRegionQueryHref = (url: Pick<URL, "href">, region: SupportedRegion): string => {
  const next = withRegionQuery(url, region);
  return `${next.pathname}${next.search}`;
};

/**
 * Returns where a region-query page should be for the saved region, or null when it is not one
 * or needs no change. A valid `region` parameter wins over the saved region for that view, so a
 * shared link shows what it names; an invalid one is replaced.
 */
export const getRegionQueryTarget = (
  url: { readonly href: string; readonly searchParams: Pick<URLSearchParams, "getAll"> },
  routeId: string | null | undefined,
  savedRegion: SupportedRegion
): URL | null => {
  if (!isRegionQueryRoute(routeId) || parseRegionQuery(url.searchParams) !== null) return null;
  if (savedRegion === DEFAULT_REGION && url.searchParams.getAll(REGION_QUERY_PARAM).length === 0) {
    return null;
  }
  return withRegionQuery(url, savedRegion);
};

/**
 * Where a page should be for the saved region and spoiler setting, or null when its URL already
 * matches both: the region correction first, then the spoiler one on its result.
 */
export const getPageQueryTarget = (
  url: { readonly href: string; readonly searchParams: Pick<URLSearchParams, "getAll"> },
  routeId: string | null | undefined,
  settings: { region: SupportedRegion; spoiler: boolean }
): URL | null => {
  const regionTarget = getRegionQueryTarget(url, routeId, settings.region);
  return getSpoilerQueryTarget(regionTarget ?? url, routeId, settings.spoiler) ?? regionTarget;
};
