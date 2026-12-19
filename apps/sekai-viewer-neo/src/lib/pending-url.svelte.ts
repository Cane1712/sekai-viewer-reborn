import { navigating } from "$app/state";

/**
 * The address a navigation to `pathname` is loading, or null. A page whose filters live in its
 * address reads its controls from this while the next results load, so a tap shows as chosen at
 * once (and a second tap builds on the first) instead of after the server answers.
 */
export const pendingUrl = (pathname: string): URL | null => {
  const to = navigating.to;
  return to !== null && to.url.pathname === pathname ? to.url : null;
};
