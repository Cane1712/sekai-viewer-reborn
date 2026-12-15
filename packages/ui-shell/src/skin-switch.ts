import { envUrl } from "./env-url";

/** The two appearances of the sites. Each is its own build under its own base URL. */
export type Skin = "classic" | "reborn";

export interface SkinSwitchLocation {
  readonly pathname: string;
  readonly search: string;
  readonly hash: string;
}

/**
 * The address of the page at `location` in the other skin: its base URL followed by the same
 * path, query and fragment, since both skins serve a page at the same path below their base.
 * The current page's path is used as it is, so this skin must be served from the root of its
 * host. Returns `null` when the other skin is not configured.
 */
export const buildSkinSwitchHref = (
  otherSkinBaseUrl: string | null | undefined,
  location: SkinSwitchLocation
): string | null => {
  const configured = otherSkinBaseUrl?.trim() ?? "";
  if (configured === "") return null;

  // `/` (the other skin at the root of this host) becomes an empty prefix.
  const otherBase = configured.replace(/\/+$/, "");
  const { pathname } = location;

  return `${otherBase}${pathname.startsWith("/") ? pathname : `/${pathname}`}${location.search}${location.hash}`;
};

/**
 * `location` with `name=value` added to its query when the query has no `name`, for state a
 * page keeps outside its URL that the other skin can only read from the URL.
 */
export const withSearchParam = (
  location: SkinSwitchLocation,
  name: string,
  value: string
): SkinSwitchLocation => {
  if (new URLSearchParams(location.search).has(name)) return location;
  const param = `${encodeURIComponent(name)}=${encodeURIComponent(value)}`;
  return {
    pathname: location.pathname,
    search: location.search === "" ? `?${param}` : `${location.search}&${param}`,
    hash: location.hash
  };
};

const skinBaseUrl = envUrl({ allowPath: true });

/**
 * Validates the base URL of the other skin for an app's environment contract: unset stays "",
 * a set value is a URL or path with no query or fragment (the switch appends the page's path
 * to it) and is not `/`, which would point the switch back at this site.
 */
export const envSkinBaseUrl = (input: string | undefined): string => {
  const value = skinBaseUrl(input);
  if (/[?#]/.test(value) || value.trim() === "/") {
    throw new Error("Value must be a base URL without a query or fragment, and not /.");
  }
  return value;
};
