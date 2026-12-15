// Moving the visitor to the same page in another region (the app bar's region menu and the
// Settings page). Reborn's helpers read root-relative paths, so the base path comes off first.
import { supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
import { getRegionQueryHref, isRegionQueryRoute } from "#lib/region-query.js";
import { REGION_ROUTE_PREFIXES } from "#lib/region-routes.js";
import { base, stripBase, toRebornRouteId, withBase } from "./paths";

const regions: readonly string[] = supportedRegions;
// Longer prefixes first, so `/mysekai/fixture` is not read as `/mysekai` + region.
const prefixes = REGION_ROUTE_PREFIXES.filter((prefix) => !prefix.startsWith("/api/")).sort(
  (a, b) => b.length - a.length
);

export type RegionPath = {
  /** The route prefix before the region segment, such as `/card` or `/mysekai/fixtures`. */
  prefix: string;
  region: SupportedRegion;
  /** The segments after the region (the id of a detail page, sub-pages), possibly empty. */
  rest: string[];
};

/** Splits a pathname under a region route; `null` for any other page. */
export const parseRegionPath = (pathname: string): RegionPath | null => {
  const prefix = prefixes.find((candidate) => pathname.startsWith(`${candidate}/`));
  if (prefix === undefined) return null;
  const [region, ...rest] = pathname
    .slice(prefix.length + 1)
    .split("/")
    .filter((segment) => segment.length > 0);
  if (region === undefined || !regions.includes(region)) return null;
  return { prefix, region: region as SupportedRegion, rest };
};

/** The same path in another region, keeping everything after the region segment. */
export const swapRegionInPath = (pathname: string, region: SupportedRegion): string | null => {
  const parsed = parseRegionPath(pathname);
  if (!parsed) return null;
  return [parsed.prefix, region, ...parsed.rest].join("/");
};

/**
 * Where the current page goes in another region, or `null` when the region is not part of its
 * address (the page reloads its data instead). A path region is swapped in place, keeping the
 * query; a detail item missing in the new region shows Reborn's "not in this region" state,
 * which links to the regions that have it. A page Reborn keys by `?region=` (the home page)
 * gets the query. `url` is `page.url`, base path included.
 */
export const regionSwitchHref = (
  url: URL,
  region: SupportedRegion,
  routeId: string | null,
  basePath: string = base
): string | null => {
  const pathname = stripBase(url.pathname, basePath);
  const parsed = parseRegionPath(pathname);
  if (parsed) {
    if (parsed.region === region) return null;
    return `${withBase(swapRegionInPath(pathname, region)!, basePath)}${url.search}`;
  }
  if (isRegionQueryRoute(toRebornRouteId(routeId))) return getRegionQueryHref(url, region);
  return null;
};

// A region chosen on the Settings page applies to the page the visitor goes back to. The flag is
// in memory: it covers the Back navigation of the same tab, which is the only case that needs it
// (drawer links already point at the new region).
let pendingRegion: SupportedRegion | null = null;

export const markRegionChanged = (region: SupportedRegion): void => {
  pendingRegion = region;
};

/** The region chosen since the last call, once. */
export const consumeRegionChange = (): SupportedRegion | null => {
  const region = pendingRegion;
  pendingRegion = null;
  return region;
};
