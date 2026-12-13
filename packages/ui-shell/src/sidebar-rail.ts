import { readCookie, readDocumentCookie } from "./shared-settings";

export const SIDEBAR_COLLAPSED_COOKIE_MAX_AGE_SECONDS = 31_536_000;

/** The part of SvelteKit's `cookies` that the layout server load needs. */
export type SidebarCollapsedCookieReader = {
  get: (name: string) => string | undefined;
};

/** True when the site cookie saved a collapsed desktop rail. */
export const readSidebarCollapsedCookie = (
  cookies: SidebarCollapsedCookieReader,
  cookieName: string
): boolean => cookies.get(cookieName) === "1";

/** Builds the site-wide, SameSite=Lax cookie written by the rail toggle. */
export const buildSidebarCollapsedCookie = (cookieName: string, collapsed: boolean): string =>
  `${cookieName}=${collapsed ? "1" : "0"}; Path=/; Max-Age=${SIDEBAR_COLLAPSED_COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;

/**
 * Set on `<html>` by a site's inline head script when the cookie saved a collapsed rail, so a
 * server render that does not read cookies shows the rail at its collapsed width before first
 * paint (see `viewer-shell.svelte`). Remove it once the shell has the saved state.
 */
export const SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE = "data-sidebar-collapsed";

/** True when the site cookie saved a collapsed desktop rail, read in the browser. */
export const readDocumentSidebarCollapsed = (cookieName: string): boolean =>
  readSidebarCollapsedCookie(
    { get: (name) => readCookie(readDocumentCookie(), name) ?? undefined },
    cookieName
  );

/** Hands the rail width back to the shell's own state. */
export const clearSidebarCollapsedRootAttribute = (): void => {
  document.documentElement.removeAttribute(SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE);
};
