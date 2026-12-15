// Legacy tool addresses mapped to current paths (base path removed). Pages redirect; the
// tracker's data endpoints are rerouted so a page still running an older bundle keeps working.
import { isTrackerSupportedRegion, type TrackerSupportedRegion } from "#lib/regions.js";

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
 * Null when the path is current. `readPreferredRegion` (the shared cookie) is called only when
 * the old address names no region.
 */
export const getLegacyRedirectPath = (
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
    return `/music-recommender${query === "" ? "" : `?${query}`}`;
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
