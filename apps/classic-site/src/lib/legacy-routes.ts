// The original viewer's tool and media addresses mapped to current paths (base path removed).
// Tool pages redirect, and the tracker's data endpoints are rerouted so a page still running an
// older bundle keeps working. `/l2d` goes to `/live2d`, and addresses that name one story go to
// the reader pages; the story selectors stay at their addresses. The content addresses are in
// `routing.ts`, which also turns these paths into redirects.
import { isTrackerSupportedRegion, type TrackerSupportedRegion } from "#tools/lib/regions.js";
import { classicLeafStory, isClassicStoryCategory } from "#classic/story/classic-story.js";
import { isSupportedRegion, type SupportedRegion } from "#media-lab/lib/region-selection.svelte.js";

export const TRACKER_ENDPOINTS = [
  "cards",
  "chapter",
  "events",
  "graph",
  "honors",
  "snapshot",
  "time"
] as const;

const DEFAULT_TRACKER_REGION: TrackerSupportedRegion = "jp";

/** Case-insensitive; CN and anything else fall to JP. */
export const resolveTrackerRegion = (
  ...candidates: readonly (string | null | undefined)[]
): TrackerSupportedRegion => {
  for (const candidate of candidates) {
    const normalized = candidate?.trim().toLowerCase() ?? "";
    if (isTrackerSupportedRegion(normalized)) return normalized;
  }
  return DEFAULT_TRACKER_REGION;
};

const positiveId = (value: string | null): string | null =>
  value !== null && /^\d+$/.test(value) && Number(value) > 0 ? value : null;

/** Legacy `?id=` becomes `?eventId=`; `region` is dropped because the path carries it. */
const trackerSearch = (search: URLSearchParams): string => {
  const next = new URLSearchParams(search);
  const legacyId = positiveId(next.get("id"));
  next.delete("id");
  next.delete("region");
  if (legacyId !== null && !next.has("eventId")) next.set("eventId", legacyId);
  const query = next.toString();
  return query === "" ? "" : `?${query}`;
};

const decode = (segment: string): string | null => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
};

/**
 * Where an old tool address moved; null when the path is current. `readPreferredRegion` (the shared cookie) is called only when
 * the old address names no region.
 */
export const getLegacyToolRedirectPath = (
  pathname: string,
  search: URLSearchParams,
  readPreferredRegion: () => string | null | undefined = () => null
): string | null => {
  // The router decodes route parameters, so an encoded segment must match here as it would
  // there; otherwise `/eventtracker/%65n` would take the saved region instead of `en`.
  const segments = pathname.split("/").filter(Boolean).map(decode);
  if (!segments.every((segment): segment is string => segment !== null)) return null;
  const [first, second, ...rest] = segments;
  if (first === "eventtracker" && rest.length === 0) {
    const named = [second, search.get("region")]
      .map((value) => value?.trim().toLowerCase() ?? "")
      .find(isTrackerSupportedRegion);
    const region = named ?? resolveTrackerRegion(readPreferredRegion());
    return `/tracker/${region}${trackerSearch(search)}`;
  }
  if (first === "music_recommend" && second === undefined) {
    const query = search.toString();
    const suffix = query === "" ? "" : `?${query}`;
    return `/music-recommender${suffix}`;
  }
  return null;
};

/** `/eventtracker/<region>/graph` to `/tracker/<region>/graph`. */
export const rerouteLegacyEndpoint = (pathname: string): string | undefined => {
  const match = /^\/([^/]+)\/([^/]+)\/([^/]+)\/?$/.exec(pathname);
  if (!match) return undefined;
  const [root, region, endpoint] = match.slice(1).map(decode);
  if (root !== "eventtracker" || typeof region !== "string") return undefined;
  return (TRACKER_ENDPOINTS as readonly (string | null | undefined)[]).includes(endpoint)
    ? `/tracker/${encodeURIComponent(region)}/${endpoint}`
    : undefined;
};

/** Listed but never opened. */
const disabledCategory = "liveTalk";

const isIndex = (value: string | undefined): value is string =>
  value !== undefined && value.length > 0 && value.length <= 9 && /^[0-9]+$/.test(value);

export { classicLeafStory };

const isStorySegment = (value: string | undefined): value is string =>
  value !== undefined && value.length > 0 && value.length <= 64 && /^[A-Za-z0-9_-]+$/.test(value);

export type LegacyRedirect = {
  /** The new path, without the base path, query included. */
  readonly location: string;
  /**
   * Whether the target depends on the visitor's saved region (a selector leaf without
   * `?region=`), so the answer must not be cached for everyone.
   */
  readonly personal: boolean;
};

/**
 * Where an old media address moved, or `null` when `pathname` is not one (or names nothing, which then
 * answers 404). `preferredRegion` is asked only for a selector leaf without `?region=`.
 */
export const getLegacyMediaRedirect = (
  pathname: string,
  search: string,
  preferredRegion: () => SupportedRegion
): LegacyRedirect | null => {
  // The router decodes route parameters, so an encoded segment must match here as it would
  // there; otherwise the selector page would answer the leaf without the saved region.
  const parts = pathname.split("/").filter(Boolean).map(decode);
  if (!parts.every((part): part is string => part !== null)) return null;
  const [root, ...rest] = parts;
  const fixed = (path: string): LegacyRedirect => ({
    location: `${path}${search}`,
    personal: false
  });

  if (root === "l2d") {
    if (rest.length === 0) return fixed("/live2d");
    return rest.length === 1 ? fixed(`/live2d/${encodeURIComponent(rest[0]!)}`) : null;
  }

  if (root !== "storyreader" && root !== "storyreader-live2d") return null;
  const readerBase = root === "storyreader" ? "/story-reader" : "/live2d/story-reader";
  if (rest.length === 0) return null;

  // The deep link the content site built before: `/storyreader/<region>/<type>/<id>`.
  const [first, ...segments] = rest as [string, ...string[]];
  if (isSupportedRegion(first)) {
    const [storyType, storyId] = segments;
    return segments.length === 2 && isStorySegment(storyType) && isStorySegment(storyId)
      ? fixed(`${readerBase}/${first}/${storyType}/${storyId}`)
      : null;
  }

  const query = new URLSearchParams(search);
  const asked = query.get("region");
  const askedRegion = asked !== null && isSupportedRegion(asked) ? asked : null;
  const toStory = (base: string, storyType: string, storyId: string): LegacyRedirect => ({
    location: `${base}/${askedRegion ?? preferredRegion()}/${storyType}/${storyId}${search}`,
    personal: askedRegion === null
  });

  if (first === "mysekaiTalk") {
    // Only the text reader reads talks.
    if (segments.length === 1 && isIndex(segments[0])) {
      return toStory("/story-reader", "mysekai-talk", segments[0]);
    }
    if (segments.length === 0 && root === "storyreader-live2d") {
      return fixed("/storyreader/mysekaiTalk");
    }
    return null;
  }
  if (first === disabledCategory) return fixed(`/${root}`);
  if (!isClassicStoryCategory(first)) return null;

  const leaf = classicLeafStory(first, segments);
  // A drill-down level (or a path that names nothing) is the selector page's to answer.
  return leaf ? toStory(readerBase, leaf.storyType, leaf.storyId) : null;
};
