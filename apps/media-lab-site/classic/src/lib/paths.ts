// The kit's path helpers bound to this build's base path.
import * as kit from "@platform/ui-classic/paths";

export {
  crossSiteHref,
  matchesPageRoute,
  toRebornPageRoutes,
  toRebornRouteId,
  type SkinLocation
} from "@platform/ui-classic/paths";

/** `paths.base` of this build: `/classic`, another path, or `""` on its own host. */
export const base: string = __CLASSIC_BASE_PATH__;

export const appDir: string = __CLASSIC_APP_DIR__;

/**
 * MySekai talks are read at the reader's address with a story type Reborn's reader does not
 * have, so the path matches a Reborn route that would answer 404.
 */
const classicOnlyRoutes = ["/story-reader/[region]/mysekai-talk/[...rest]"];

export const stripBase = (pathname: string, basePath: string = base): string =>
  kit.stripBase(pathname, basePath);

export const withBase = (path: string, basePath: string = base): string =>
  kit.withBase(path, basePath);

export const buildRebornHref = (
  rebornBaseUrl: string | null | undefined,
  location: kit.SkinLocation,
  rebornRoutes: readonly string[],
  basePath: string = base
): string | null =>
  kit.buildRebornHref(rebornBaseUrl, location, rebornRoutes, basePath, classicOnlyRoutes);
