// Reborn's routing helpers below the classic base path, and the original viewer's addresses.
// They read and return root-relative paths; SvelteKit's `reroute` expects the returned path to
// keep the base.
import { classicHonorTypes, classicMissionFamilies } from "@platform/ui-classic/nav";
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import { UNIT_CODE_ORDER } from "#content/lib/domain/unit-profile.js";
import { rerouteUnknownRegion } from "#content/lib/region-routes.js";
import {
  getLegacyMediaRedirect,
  getLegacyToolRedirectPath,
  rerouteLegacyEndpoint
} from "./legacy-routes";
import { stripBase, withBase } from "./paths";
import { rebornAppOfSegment } from "./reborn-apps";

/**
 * Reborn's unknown-region reroute for a pathname that includes the base path, and the old
 * tracker endpoints (`/eventtracker/<region>/graph`), so a page still running an older bundle
 * reaches today's endpoints without a redirect round trip.
 */
export const rerouteUnderBase = (pathname: string, basePath: string): string | undefined => {
  const path = stripBase(pathname, basePath);
  const target = rerouteLegacyEndpoint(path) ?? rerouteUnknownRegion(path);
  return target === undefined ? undefined : withBase(target, basePath);
};

// The original viewer's content addresses carry no region (`/card/12`, `/music`, `/chara/3`).
// Each goes to the same page in the visitor's region. Tool and media addresses (`/eventtracker`,
// `/l2d`, `/storyreader/...`) are mapped by `legacy-routes.ts`.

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

export type LegacyTarget = {
  /** The page to send the visitor to, root-relative, with its query. */
  location: string;
  /**
   * Whether the answer must not be cached: the target depends on the visitor's saved region, or
   * the address may get a page of its own again.
   */
  personal: boolean;
};

/**
 * First segments of the original viewer's pages that ended with its accounts and Strapi: the
 * user pages, sign-in callbacks, announcements and the translation editor.
 */
const retiredSegments: ReadonlySet<string> = new Set([
  "user",
  "connect",
  "announcement",
  "translation"
]);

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
 * one, or is one of today's pages. `readRegion` gives the visitor's saved region; it is called
 * only when the address names no region. A query the target sets (the mission family) wins over
 * the visitor's.
 */
export const resolveLegacyPath = (
  pathname: string,
  search: string,
  readRegion: () => SupportedRegion
): LegacyTarget | null => {
  // The router decodes route parameters, so an encoded segment must match here as it would
  // there.
  const segments = pathname
    .split("/")
    .filter((segment) => segment.length > 0)
    .map(decode);
  if (!segments.every((segment): segment is string => segment !== null)) return null;
  // The query is dropped: a sign-in callback carries tokens in it.
  if (segments[0] !== undefined && retiredSegments.has(segments[0])) {
    return { location: "/", personal: true };
  }
  const app = rebornAppOfSegment(segments[0]);
  if (app === "tools") {
    const location = getLegacyToolRedirectPath(pathname, new URLSearchParams(search), readRegion);
    return location === null ? null : { location, personal: true };
  }
  if (app === "mediaLab") return getLegacyMediaRedirect(pathname, search, readRegion);

  const match = matchContentPath(segments);
  if (!match) return null;
  const target = contentResolvers[match.key]?.(readRegion(), match.id);
  if (!target) return null;
  const params = new URLSearchParams(search);
  for (const [name, value] of Object.entries(target.query ?? {})) params.set(name, value);
  const query = params.toString();
  const suffix = query ? `?${query}` : "";
  return { location: `${target.path}${suffix}`, personal: true };
};

/**
 * The address to send a visitor to for an old address, under the base path, and whether it is
 * the visitor's own. Null when the path is not an old address.
 */
export const legacyRedirectLocation = (
  pathname: string,
  search: string,
  readRegion: () => SupportedRegion,
  basePath: string
): LegacyTarget | null => {
  const target = resolveLegacyPath(pathname, search, readRegion);
  return target && { ...target, location: withBase(target.location, basePath) };
};
