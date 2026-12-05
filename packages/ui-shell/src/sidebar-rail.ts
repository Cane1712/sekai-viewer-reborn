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
