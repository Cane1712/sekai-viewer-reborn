// The kit's path helpers bound to this build's base path. Internal links go through `resolve()`
// from `$app/paths`, which adds the base; these cover a pathname read from `page.url` and code
// that cannot use `resolve`.
import * as kit from "@platform/ui-classic/paths";
import type { SkinLocation } from "@platform/ui-classic/paths";

export {
  crossSiteHref,
  matchesPageRoute,
  toRebornPageRoutes,
  toRebornRouteId,
  type SkinLocation
} from "@platform/ui-classic/paths";

/** `paths.base` of this build: `/classic`, another path, or `""` on its own host. */
export const base: string = __CLASSIC_BASE_PATH__;

/** SvelteKit's `appDir` of this build (`_app` unless `CLASSIC_APP_DIR` says otherwise). */
export const appDir: string = __CLASSIC_APP_DIR__;

/** `pathname` without the base path; `/` for the base itself. Paths outside it are kept. */
export const stripBase = (pathname: string, basePath: string = base): string =>
  kit.stripBase(pathname, basePath);

/** A root-relative path (`/cards/jp`) under the base path, for code that cannot use `resolve`. */
export const withBase = (path: string, basePath: string = base): string =>
  kit.withBase(path, basePath);

/**
 * The address of the current page in the Reborn skin, or Reborn's home for a page Reborn does
 * not have; `null` when the Reborn URL is not configured, so the switch hides.
 */
export const buildRebornHref = (
  rebornBaseUrl: string | null | undefined,
  location: SkinLocation,
  rebornRoutes: readonly string[],
  basePath: string = base
): string | null => kit.buildRebornHref(rebornBaseUrl, location, rebornRoutes, basePath);
