// The kit's path helpers bound to this build's base path. A pathname read from `page.url`
// includes the base path and must lose it before it is compared with a route path or handed to
// Reborn code, which assumes the root.
import {
  buildRebornHref as buildRebornHrefUnder,
  stripBase as stripBaseOf,
  withBase as withBaseOf,
  type SkinLocation
} from "@platform/ui-classic/paths";

export {
  crossSiteHref,
  matchesPageRoute,
  toRebornPageRoutes,
  toRebornRouteId,
  type SkinLocation
} from "@platform/ui-classic/paths";

/** `/classic`, another path, or `""` on its own host. */
export const base: string = __CLASSIC_BASE_PATH__;

/** `_app` unless `CLASSIC_APP_DIR` says otherwise. */
export const appDir: string = __CLASSIC_APP_DIR__;

/** `/` for the base itself; paths outside it are kept. */
export const stripBase = (pathname: string, basePath: string = base): string =>
  stripBaseOf(pathname, basePath);

/** A root-relative path (`/cards/jp`) under the base path, for code that cannot use `resolve`. */
export const withBase = (path: string, basePath: string = base): string =>
  withBaseOf(path, basePath);

/**
 * The current page in the Reborn skin, or Reborn's home for a page it does not have. `null` when
 * the Reborn URL is not configured, so the switch hides.
 */
export const buildRebornHref = (
  rebornBaseUrl: string | null | undefined,
  location: SkinLocation,
  rebornRoutes: readonly string[],
  basePath: string = base
): string | null => buildRebornHrefUnder(rebornBaseUrl, location, rebornRoutes, basePath);
