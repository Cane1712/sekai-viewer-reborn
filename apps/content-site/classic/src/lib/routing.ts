// Reborn's routing helpers below the classic base path, and the original viewer's addresses.
// They read and return root-relative paths; SvelteKit's `reroute` expects the returned path to
// keep the base.
import { classicHonorTypes, classicMissionFamilies } from "@platform/ui-classic/nav";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { UNIT_CODE_ORDER } from "#lib/domain/unit-profile.js";
import { rerouteUnknownRegion } from "#lib/region-routes.js";
import { crossSiteHref, stripBase, withBase } from "./paths";

/** Reborn's unknown-region reroute for a pathname that includes the base path. */
export const rerouteUnderBase = (pathname: string, basePath: string): string | undefined => {
  const target = rerouteUnknownRegion(stripBase(pathname, basePath));
  return target === undefined ? undefined : withBase(target, basePath);
};

// The original viewer's content addresses carry no region (`/card/12`, `/music`, `/chara/3`).
// Each goes to the same page in the visitor's region. Tool and lab addresses (`/eventtracker`,
// `/l2d`, `/storyreader/...`) belong to the other two sites, whose classic builds map them on.

type Target = { path: string; query?: Readonly<Record<string, string>> };
type Resolver = (region: SupportedRegion, id: string | undefined) => Target | null;

/** Master data ids as the original addresses wrote them: a positive integer without leading zeros. */
const isClassicId = (value: string): boolean => /^[1-9]\d*$/.test(value);

/** A list with an optional numeric detail: `/card` and `/card/<id>`. */
const listAndDetail =
  (listPath: string, detailPath: string): Resolver =>
  (region, id) => {
    if (id === undefined) return { path: `${listPath}/${region}` };
    return isClassicId(id) ? { path: `${detailPath}/${region}/${id}` } : null;
  };

const listOnly =
  (listPath: string): Resolver =>
  (region, id) =>
    id === undefined ? { path: `${listPath}/${region}` } : null;

const contentResolvers: Readonly<Record<string, Resolver>> = {
  card: listAndDetail("/cards", "/card"),
  music: listAndDetail("/musics", "/music"),
  gacha: listAndDetail("/gachas", "/gacha"),
  event: listAndDetail("/events", "/event"),
  chara: listAndDetail("/characters", "/character"),
  virtual_live: listAndDetail("/virtual-lives", "/virtual-live"),
  "mysekai/fixture": listAndDetail("/mysekai/fixtures", "/mysekai/fixture"),
  stamp: listOnly("/stamps"),
  comic: listOnly("/comics"),
  unit: (region, id) =>
    id !== undefined && (UNIT_CODE_ORDER as readonly string[]).includes(id)
      ? { path: `/unit/${region}/${id}` }
      : null,
  mission: (region, id) =>
    id !== undefined && Object.hasOwn(classicMissionFamilies, id)
      ? {
          path: `/missions/${region}`,
          query: { family: classicMissionFamilies[id as keyof typeof classicMissionFamilies] }
        }
      : null,
  honor: (region, id) => {
    if (id === undefined || !Object.hasOwn(classicHonorTypes, id)) return null;
    const honorType = classicHonorTypes[id as keyof typeof classicHonorTypes];
    return honorType
      ? { path: `/honors/${region}`, query: { honor_type: honorType } }
      : { path: `/honors/${region}` };
  }
};

/** First path segments of the tools site: the original viewer's and Reborn's. */
const toolsSegments = new Set([
  "eventtracker",
  "music_recommend",
  "event_calc",
  "eventanalyzer",
  "tracker",
  "music-recommender"
]);

/** First path segments of the media lab: the original viewer's and Reborn's. */
const mediaLabSegments = new Set([
  "l2d",
  "storyreader",
  "storyreader-live2d",
  "chibi",
  "live2d",
  "story-reader"
]);

export type LegacyTarget =
  /** A page of this build, root-relative, with the query to send. */
  | { kind: "content"; path: string; search: string }
  /** A page of the tools or media lab site: the same path and query there. */
  | { kind: "tools" | "mediaLab"; path: string; search: string };

const decode = (segment: string): string | null => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
};

const matchContentPath = (
  segments: readonly string[]
): { key: string; id: string | undefined } | null => {
  if (segments[0] === "mysekai" && segments[1] === "fixture") {
    return segments.length > 3 ? null : { key: "mysekai/fixture", id: segments[2] };
  }
  if (segments.length === 0 || segments.length > 2) return null;
  const key = segments[0]!;
  // A decoded segment can hold a slash; only two segments name the fixtures.
  if (key.includes("/")) return null;
  return Object.hasOwn(contentResolvers, key) ? { key, id: segments[1] } : null;
};

/**
 * Where an address of the original viewer goes, or null when the path (base removed) is not
 * one. `readRegion` gives the visitor's saved region; it is called only for content addresses.
 * A query the target sets (the mission family) wins over the visitor's.
 */
export const resolveLegacyPath = (
  pathname: string,
  search: string,
  readRegion: () => SupportedRegion
): LegacyTarget | null => {
  // The router decodes route parameters, so an encoded segment must match here as it would
  // there. The other sites read the path as written and decode it the same way.
  const segments = pathname
    .split("/")
    .filter((segment) => segment.length > 0)
    .map(decode);
  if (!segments.every((segment): segment is string => segment !== null)) return null;
  const first = segments[0];
  if (first !== undefined && toolsSegments.has(first))
    return { kind: "tools", path: pathname, search };
  if (first !== undefined && mediaLabSegments.has(first)) {
    return { kind: "mediaLab", path: pathname, search };
  }

  const match = matchContentPath(segments);
  if (!match) return null;
  const target = contentResolvers[match.key]?.(readRegion(), match.id);
  if (!target) return null;
  const params = new URLSearchParams(search);
  for (const [name, value] of Object.entries(target.query ?? {})) params.set(name, value);
  const query = params.toString();
  return { kind: "content", path: target.path, search: query ? `?${query}` : "" };
};

export type SiteBaseUrls = {
  readonly tools: string | null | undefined;
  readonly mediaLab: string | null | undefined;
};

/**
 * The address to send a visitor to for an old address: a page of this build under the base
 * path, or the other site's page. Null when the path is not an old address, or when it belongs
 * to a site whose address is not configured (the page then answers 404 inside the shell).
 */
export const legacyRedirectLocation = (
  pathname: string,
  search: string,
  readRegion: () => SupportedRegion,
  sites: SiteBaseUrls,
  basePath: string
): string | null => {
  const target = resolveLegacyPath(pathname, search, readRegion);
  if (!target) return null;
  if (target.kind === "content") return `${withBase(target.path, basePath)}${target.search}`;
  const siteBase = target.kind === "tools" ? sites.tools : sites.mediaLab;
  if (!siteBase?.trim()) return null;
  return `${crossSiteHref(siteBase, target.path)}${target.search}`;
};
