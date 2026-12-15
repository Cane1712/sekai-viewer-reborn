// The target of `/region-switch?to=<path>&region=<region>`, kept for existing links: the same
// page in another region, or that region's list when the item is missing there.
import {
  getCardsRegionsByIdAvailability,
  getEventsRegionsByIdAvailability,
  getGachasRegionsByIdAvailability,
  getGameCharactersRegionsByIdAvailability,
  getMusicsRegionsByIdAvailability,
  getVirtualLivesRegionsByIdAvailability
} from "@platform/sekai-master-api-sdk";
import { supportedRegions, type SupportedRegion } from "#content/lib/domain/regions.js";
import { normalizeAvailableRegions } from "#content/lib/server/available-regions.js";
import { readSpoilerQuery, withSpoilerQuery } from "#content/lib/spoiler-query.js";
import { stripBase, withBase } from "#classic/paths.js";
import { parseRegionPath, swapRegionInPath } from "#classic/region-switch.js";

/** The list of each detail route, where a visitor goes when the item is missing. */
export const REGION_DETAIL_LISTS: Readonly<Record<string, string>> = {
  "/card": "/cards",
  "/music": "/musics",
  "/event": "/events",
  "/gacha": "/gachas",
  "/virtual-live": "/virtual-lives",
  "/character": "/characters",
  "/costume": "/costumes",
  "/mysekai/fixture": "/mysekai/fixtures",
  "/mysekai/material": "/mysekai/materials"
};

type AvailabilityRequest = (options: {
  baseUrl: string;
  path: { id: string };
}) => Promise<{ data?: unknown; error?: unknown }>;

/** The detail routes the master API can say an item's regions for. */
const availabilityRequests: Readonly<Record<string, AvailabilityRequest>> = {
  "/card": getCardsRegionsByIdAvailability as AvailabilityRequest,
  "/music": getMusicsRegionsByIdAvailability as AvailabilityRequest,
  "/event": getEventsRegionsByIdAvailability as AvailabilityRequest,
  "/gacha": getGachasRegionsByIdAvailability as AvailabilityRequest,
  "/virtual-live": getVirtualLivesRegionsByIdAvailability as AvailabilityRequest,
  "/character": getGameCharactersRegionsByIdAvailability as AvailabilityRequest
};

/** The regions serving one item of a detail route; `null` when unknown. Never rejects. */
export const fetchItemRegions = async (
  baseUrl: string,
  prefix: string,
  id: string
): Promise<SupportedRegion[] | null> => {
  const request = availabilityRequests[prefix];
  if (!request) return null;
  try {
    const response = await request({ baseUrl, path: { id } });
    return response.error ? null : normalizeAvailableRegions(response.data, { regionMaps: true });
  } catch {
    return null;
  }
};

const LOCAL_ORIGIN = "http://local.invalid";

/**
 * A path that stays on this site once it is a `Location` header: root-relative, and naming no
 * other host after the browser normalises it (`//host`, `/\host`, or `/x/..//host`).
 */
export const isSameSitePath = (value: string): boolean => {
  // eslint-disable-next-line no-control-regex
  if (!value.startsWith("/") || value.includes("\\") || /[\x00-\x1F\x7F]/.test(value)) {
    return false;
  }
  try {
    const url = new URL(value, LOCAL_ORIGIN);
    return url.origin === LOCAL_ORIGIN && !url.pathname.startsWith("//");
  } catch {
    return false;
  }
};

/** A same-site path, normalised, or `null`. */
export const toLocalPath = (value: string | null): URL | null => {
  if (!value || value.startsWith("//") || !isSameSitePath(value)) return null;
  return new URL(value, LOCAL_ORIGIN);
};

/**
 * Where `to` (base path removed) goes in `region`. `lookup` answers which regions serve one item
 * of a detail route (`null` when unknown).
 */
export const resolveRegionSwitchTarget = async (
  to: URL,
  region: SupportedRegion,
  lookup: (prefix: string, id: string) => Promise<SupportedRegion[] | null>
): Promise<string> => {
  const parsed = parseRegionPath(to.pathname);
  if (!parsed) return `${to.pathname}${to.search}`;
  const list = REGION_DETAIL_LISTS[parsed.prefix];
  const id = parsed.rest[0];
  if (list && id !== undefined) {
    const regions = await lookup(parsed.prefix, id);
    // An unknown answer keeps the item: its page shows its own "not in this region" state.
    if (regions !== null && !regions.includes(region)) {
      const listUrl = withSpoilerQuery(
        new URL(`${list}/${region}`, LOCAL_ORIGIN),
        readSpoilerQuery(to.searchParams)
      );
      return `${listUrl.pathname}${listUrl.search}`;
    }
  }
  return `${swapRegionInPath(to.pathname, region)}${to.search}`;
};

/**
 * The redirect target of `/region-switch` for its query, under `basePath`: the switched page, the
 * same path when the region is not a supported one, or home when `to` is not a same-site path.
 */
export const regionSwitchLocation = async (
  searchParams: URLSearchParams,
  lookup: (prefix: string, id: string) => Promise<SupportedRegion[] | null>,
  basePath: string
): Promise<string> => {
  const home = withBase("/", basePath);
  const to = toLocalPath(searchParams.get("to"));
  if (!to) return home;
  to.pathname = stripBase(to.pathname, basePath);
  const region = searchParams.get("region") ?? "";
  const target = (supportedRegions as readonly string[]).includes(region)
    ? await resolveRegionSwitchTarget(to, region as SupportedRegion, lookup)
    : `${to.pathname}${to.search}`;
  const location = withBase(target, basePath);
  return isSameSitePath(location) ? location : home;
};
