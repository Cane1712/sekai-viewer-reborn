// A classic build is served under a base path (`/classic`, another path, or `""` on its own host).
// A pathname read from `page.url` includes it and must lose it before it is compared with a route
// path or handed to Reborn code, which assumes the root. Each app binds these to its own base.

const isUnderBase = (pathname: string, basePath: string): boolean =>
  basePath === "" || pathname === basePath || pathname.startsWith(`${basePath}/`);

/** `pathname` without `basePath`; `/` for the base itself. Paths outside it are kept. */
export const stripBase = (pathname: string, basePath: string): string => {
  if (basePath === "" || !isUnderBase(pathname, basePath)) return pathname;
  return pathname.slice(basePath.length) || "/";
};

/** A root-relative path (`/cards/jp`) under `basePath`, for code that cannot use `resolve`. */
export const withBase = (path: string, basePath: string): string => {
  if (basePath === "") return path;
  return path === "/" ? `${basePath}/` : `${basePath}${path}`;
};

/** The parts of a URL another skin's address is built from; `page.url` fits. */
export type SkinLocation = {
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
};

const isRouteGroup = (segment: string): boolean => segment.startsWith("(") && segment.endsWith(")");

/**
 * Reborn's page routes, as route ids, from the keys of a glob over Reborn's `+page.svelte`
 * files: `../src/routes/card/[region]/[id]/+page.svelte` becomes `/card/[region]/[id]`. Route
 * groups (`(name)`) are dropped as SvelteKit drops them from URLs.
 */
export const toRebornPageRoutes = (globKeys: readonly string[]): string[] =>
  globKeys.map((key) => {
    const relative = key.slice(key.indexOf("/routes/") + "/routes".length);
    const segments = relative
      .split("/")
      .filter((segment) => segment !== "" && segment !== "+page.svelte" && !isRouteGroup(segment));
    return `/${segments.join("/")}`;
  });

const decodeSegment = (segment: string): string | null => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
};

/** `null` for a segment that does not decode; it matches no pattern. */
const segmentMatches = (pattern: string, value: string | null): boolean => {
  if (value === null) return false;
  if (pattern.startsWith("[") && pattern.endsWith("]")) return value !== "";
  return pattern === value;
};

/**
 * Whether a pathname (base removed) is served by one of `routes`. Segments are compared decoded,
 * as SvelteKit routes them. Parameters match any one segment, optional parameters may be absent,
 * rest parameters take the remaining segments. Matchers (`[id=integer]`) are not evaluated:
 * Reborn answers a mismatch with its own 404.
 */
export const matchesPageRoute = (pathname: string, routes: readonly string[]): boolean => {
  const parts = pathname.split("/").filter(Boolean).map(decodeSegment);
  return routes.some((route) => {
    const patterns = route.split("/").filter(Boolean);
    const walk = (patternIndex: number, partIndex: number): boolean => {
      if (patternIndex === patterns.length) return partIndex === parts.length;
      const pattern = patterns[patternIndex]!;
      if (pattern.startsWith("[...")) return parts.slice(partIndex).every((part) => part !== null);
      if (pattern.startsWith("[[") && walk(patternIndex + 1, partIndex)) return true;
      if (partIndex === parts.length) return false;
      return segmentMatches(pattern, parts[partIndex]!) && walk(patternIndex + 1, partIndex + 1);
    };
    return walk(0, 0);
  });
};

/**
 * The address of the current page in the Reborn skin: Reborn's base URL followed by the same
 * path (base removed, as encoded in `location`), query and fragment. A page Reborn does not have,
 * or one matching `classicOnlyRoutes` (a classic page at an address Reborn would answer with a
 * 404), goes to Reborn's home. `null` when the Reborn URL is not configured, so the switch hides.
 */
export const buildRebornHref = (
  rebornBaseUrl: string | null | undefined,
  location: SkinLocation,
  rebornRoutes: readonly string[],
  basePath: string,
  classicOnlyRoutes: readonly string[] = []
): string | null => {
  const configured = rebornBaseUrl?.trim() ?? "";
  if (configured === "") return null;
  const rebornBase = configured.replace(/\/+$/, "");
  // Routing ignores empty segments, so `/classic//cards` is the cards page; written after a base
  // of `/` (an empty `rebornBase`), `//cards` would be a protocol-relative URL to host `cards`.
  const pathname = stripBase(location.pathname, basePath).replace(/\/{2,}/g, "/");
  if (!matchesPageRoute(pathname, rebornRoutes) || matchesPageRoute(pathname, classicOnlyRoutes)) {
    return `${rebornBase}/`;
  }
  return `${rebornBase}${pathname}${location.search}${location.hash}`;
};

/**
 * A link to another site (tools, media lab, Reborn): its base URL from the public variables and
 * a path. An unset base keeps the path root-relative, for hosts that route by path.
 */
export const crossSiteHref = (siteBaseUrl: string | null | undefined, path: string): string =>
  `${(siteBaseUrl ?? "").trim().replace(/\/+$/, "")}${path.startsWith("/") ? path : `/${path}`}`;

/**
 * The Reborn route id of a classic route id: route groups dropped, so
 * `/(classic)/card/[region]/[id]` becomes `/card/[region]/[id]` and `/(classic)` becomes `/`.
 * Reborn's page-cache tables and helpers are keyed by Reborn's ids.
 */
export const toRebornRouteId = (routeId: string | null): string | null => {
  if (routeId === null) return null;
  const segments = routeId.split("/").filter((segment) => segment !== "" && !isRouteGroup(segment));
  return `/${segments.join("/")}`;
};
