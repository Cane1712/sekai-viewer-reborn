// The visitor's server and Settings › Spoilers live in the browser (cookies the server never
// reads), so every URL renders the same for everyone and the edge may keep it (DESIGN.md ›
// Edge caching). A page or endpoint whose answer depends on one of them reads it from its URL
// instead: `?region=` where the path names no server, `?spoiler=1` where unreleased content
// changes the answer. The browser adds them (`viewTarget`); the defaults (JP, spoilers off)
// are never written, so most visitors share one URL. Keep in step with the inline script in
// src/app.html (a test runs it against `viewTarget`).
import { isRegion, type Region } from "@platform/sekai-domain";

export const REGION_PARAM = "region";
export const SPOILER_PARAM = "spoiler";
const SPOILER_ON = "1";
export const DEFAULT_REGION: Region = "jp";

/** Routes without a server in their path whose answer depends on one: they read `?region=`. */
export const regionQueryRoutes = [
  "/",
  "/api/list/[cat]",
  "/characters",
  "/library",
  "/library/more",
  "/me",
  "/model/[key]"
] as const;

/** Routes whose answer leaves unreleased content out unless `?spoiler=1` asks for it. */
export const spoilerQueryRoutes = [
  "/",
  "/api/me/[region]/cards",
  "/api/me/[region]/song-levels",
  "/api/me/[region]/songs",
  "/api/now/[region]/event-bonus",
  "/api/now/[region]/latest-card",
  "/api/ranking/[region]/events",
  "/api/schedule/[region]",
  "/characters",
  "/library",
  "/library/more",
  "/unit/[region]/[unit]"
] as const;

/** Whether `pathname` (with or without a trailing slash) is a page of `routeId`; a `[param]`
 * segment takes any one non-empty segment. */
const matchesRoute = (routeId: string, pathname: string): boolean => {
  const path = pathname.length > 1 && pathname.endsWith("/") ? pathname.slice(0, -1) : pathname;
  const routeParts = routeId.split("/");
  const pathParts = path.split("/");
  return (
    routeParts.length === pathParts.length &&
    routeParts.every((part, index) => {
      const segment = pathParts[index] ?? "";
      return part.startsWith("[") && part.endsWith("]") ? segment !== "" : part === segment;
    })
  );
};

/** Whether the page or endpoint at `pathname` reads `?region=`. */
export const readsRegionQuery = (pathname: string): boolean =>
  regionQueryRoutes.some((routeId) => matchesRoute(routeId, pathname));

/** Whether the page or endpoint at `pathname` reads `?spoiler=`. */
export const readsSpoilerQuery = (pathname: string): boolean =>
  spoilerQueryRoutes.some((routeId) => matchesRoute(routeId, pathname));

/** The query of a URL, as `URL` and SvelteKit's read-only `page.url` both have it. */
type QueryParams = Pick<URLSearchParams, "getAll">;

/** A URL, as `URL` and SvelteKit's read-only `page.url` both have it. */
type AnyUrl = {
  readonly href: string;
  readonly pathname: string;
  readonly searchParams: QueryParams;
};

/** The URL's server: its one valid `region` parameter, else null. */
export const parseRegionQuery = (params: QueryParams): Region | null => {
  const values = params.getAll(REGION_PARAM);
  return values.length === 1 && isRegion(values[0]) ? values[0] : null;
};

/** The server a region-query page renders: `?region=`, else JP. */
export const readRegionQuery = (params: QueryParams): Region =>
  parseRegionQuery(params) ?? DEFAULT_REGION;

/** Whether the URL asks for unreleased content: exactly `spoiler=1`. */
export const readSpoilerQuery = (params: QueryParams): boolean => {
  const values = params.getAll(SPOILER_PARAM);
  return values.length === 1 && values[0] === SPOILER_ON;
};

/** The settings a URL carries. */
export type ViewSettings = { readonly region: Region; readonly spoiler: boolean };

/**
 * Where `url` should be for the visitor's settings, or null when it already fits. On a
 * region-query route a valid `region` parameter wins (a shared link shows what it names) unless
 * `changed` says the visitor has just picked another server; without one the saved server is
 * written, unless it is JP. On a spoiler-query route `spoiler=1` is there exactly while spoilers
 * are on. Other routes are left alone.
 */
export const viewTarget = (url: AnyUrl, settings: ViewSettings, changed = false): URL | null => {
  const next = new URL(url.href);
  if (readsRegionQuery(url.pathname) && (changed || parseRegionQuery(url.searchParams) === null)) {
    next.searchParams.delete(REGION_PARAM);
    if (settings.region !== DEFAULT_REGION) next.searchParams.set(REGION_PARAM, settings.region);
  }
  if (readsSpoilerQuery(url.pathname) && readSpoilerQuery(url.searchParams) !== settings.spoiler) {
    next.searchParams.delete(SPOILER_PARAM);
    if (settings.spoiler) next.searchParams.set(SPOILER_PARAM, SPOILER_ON);
  }
  return next.href === url.href ? null : next;
};

/** `href` (a path of this site) as `viewTarget` would have it: path and query. */
export const viewPath = (href: string, base: string, settings: ViewSettings): string => {
  const url = new URL(href, base);
  const target = viewTarget(url, settings);
  if (target === null) return href;
  return `${target.pathname}${target.search}${target.hash}`;
};
