// Moving the visitor to the same page in another region (the app bar's region menu and the
// Settings page). Reborn's helpers read root-relative paths, so the base path comes off first.
// Content pages swap the region in their path; the tools and media lab pages follow their own
// Reborn app's rules (`region-query.ts`, `regionSwitchTarget` below).
import { supportedRegions, type SupportedRegion } from "#content/lib/domain/regions.js";
import { getRegionQueryHref, isRegionQueryRoute } from "#content/lib/region-query.js";
import { REGION_ROUTE_PREFIXES } from "#content/lib/region-routes.js";
import { isPickerStoryType } from "#media-lab/lib/story/story-picker.js";
import { isSupportedRegion } from "#media-lab/lib/region-selection.svelte.js";
import { base, stripBase, toRebornRouteId, withBase } from "./paths";
import { rebornAppOf } from "./reborn-apps";
import { getRegionChangeTarget } from "./region-query";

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

export type RegionSwitchTarget =
  | {
      readonly kind: "story";
      /** The same story in the new region; check it exists before going there. */
      readonly path: string;
      /** The story type's picker, for a story the new region does not have. */
      readonly fallback: string;
    }
  | { readonly kind: "query"; readonly href: string }
  | { readonly kind: "none" };

/**
 * Pages whose server load reads `?region=`: the Live2D list names characters by region, and the
 * classic story selectors list the region's stories.
 */
/** Index of the region segment in a story reader path, or -1 on other pages. */
const readerRegionIndex = (segments: readonly string[]): number => {
  if (segments[0] === "story-reader") return 1;
  if (segments[0] === "live2d") return 2;
  return -1;
};

const readsQueryRegion = (segments: readonly string[]): boolean =>
  (segments.length === 1 && segments[0] === "live2d") ||
  segments[0] === "storyreader" ||
  segments[0] === "storyreader-live2d";

/**
 * Where the region menu takes a media lab page (paths without the base path): a story reader to
 * the same story, a page that reads `?region=` to the new query. Other pages stay, as the
 * pickers follow the shared selection.
 */
export const regionSwitchTarget = (
  pathname: string,
  search: string,
  region: SupportedRegion
): RegionSwitchTarget => {
  const segments = pathname.split("/").filter(Boolean);
  const readerAt = readerRegionIndex(segments);
  const isReader =
    readerAt > 0 &&
    (readerAt === 1 || segments[1] === "story-reader") &&
    segments.length === readerAt + 3 &&
    isSupportedRegion(segments[readerAt]);
  if (isReader) {
    const next = [...segments];
    next[readerAt] = region;
    const storyType = segments[readerAt + 1]!;
    const pickerType = isPickerStoryType(storyType) ? storyType : "unit";
    return {
      kind: "story",
      path: `/${next.join("/")}${search}`,
      fallback: `/story-reader/${pickerType}?region=${region}`
    };
  }
  const query = new URLSearchParams(search);
  if (query.has("region") || readsQueryRegion(segments)) {
    query.set("region", region);
    return { kind: "query", href: `${pathname}?${query.toString()}` };
  }
  return { kind: "none" };
};

export type RegionChange =
  /** Go to `href` (base path included); `replace` keeps the history entry and the scroll. */
  | { readonly kind: "goto"; readonly href: string; readonly replace: boolean }
  /** A story reader: `href` when the new region has the story (ask first), else `fallback`. */
  | { readonly kind: "story"; readonly href: string; readonly fallback: string }
  /** The page stays and reloads its data. */
  | { readonly kind: "reload" };

const reload: RegionChange = { kind: "reload" };

/**
 * What the app bar's region menu does on the current page, by the Reborn app the page comes
 * from. `url` is the page's URL, base path included.
 */
export const regionChangeTarget = (
  url: URL,
  region: SupportedRegion,
  routeId: string | null,
  basePath: string = base
): RegionChange => {
  const pathname = stripBase(url.pathname, basePath);
  const app = rebornAppOf(pathname);
  if (app === "tools") {
    const target = getRegionChangeTarget(
      { pathname, searchParams: url.searchParams, hash: url.hash },
      region
    );
    return target === null
      ? reload
      : { kind: "goto", href: withBase(target, basePath), replace: false };
  }
  if (app === "mediaLab") {
    const target = regionSwitchTarget(pathname, url.search, region);
    if (target.kind === "story") {
      return {
        kind: "story",
        href: withBase(target.path, basePath),
        fallback: withBase(target.fallback, basePath)
      };
    }
    return target.kind === "query"
      ? { kind: "goto", href: withBase(target.href, basePath), replace: true }
      : reload;
  }
  const href = regionSwitchHref(url, region, routeId, basePath);
  return href === null ? reload : { kind: "goto", href, replace: false };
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
