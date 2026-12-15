// The region is part of a tools page's URL so the server renders the same page for every
// visitor; the saved region moves the visitor to the URL of their region in the browser.
import { resolveTrackerRegion } from "./legacy-routes";

/** Pages that read the region from `?region=`; the tracker regions only (no CN data). */
export const REGION_QUERY_PAGES = ["/event_calc", "/music-recommender"] as const;

/**
 * The query pages a saved region moves. Reborn's recommender reads a missing region as JP, so
 * the same address shows the same region in both skins.
 */
const SAVED_REGION_PAGES: readonly string[] = ["/event_calc"];

export type PageLocation = {
  readonly pathname: string;
  readonly searchParams: { has(name: string): boolean; toString(): string };
  readonly hash?: string;
};

const trimSlashes = (pathname: string): string => pathname.replace(/\/+$/, "");

const isRegionQueryPage = (pathname: string): boolean =>
  (REGION_QUERY_PAGES as readonly string[]).includes(trimSlashes(pathname));

const withRegion = (location: PageLocation, region: string): string => {
  const search = new URLSearchParams(location.searchParams.toString());
  search.set("region", region);
  return `${location.pathname}?${search.toString()}${location.hash ?? ""}`;
};

/** Only such a page opened without `?region=` moves, and only away from the default (JP). */
export const getSavedRegionTarget = (
  location: PageLocation,
  savedRegion: string
): string | null => {
  if (
    !SAVED_REGION_PAGES.includes(trimSlashes(location.pathname)) ||
    location.searchParams.has("region")
  )
    return null;
  const region = resolveTrackerRegion(savedRegion);
  return region === "jp" ? null : withRegion(location, region);
};

/** The tracker goes to the new region's current event; null for a page without a region. */
export const getRegionChangeTarget = (location: PageLocation, region: string): string | null => {
  const trackerRegion = resolveTrackerRegion(region);
  if (/^\/tracker\/[^/]+\/?$/.test(location.pathname)) return `/tracker/${trackerRegion}`;
  if (isRegionQueryPage(location.pathname)) return withRegion(location, trackerRegion);
  return null;
};
