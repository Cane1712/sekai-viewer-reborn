import { goto } from "$app/navigation";
import { viewHref } from "#lib/prefs/view-url.js";

/**
 * `goto` for navigations the visitor starts (keys, search, links in code), settled when the page
 * is in place. The visitor's server and spoiler setting go in the URL where the page reads them
 * (`viewHref`). A newer navigation aborts an older one; that is expected, so the abort is not
 * reported as an error.
 */
export const goToView = (href: string, options?: Parameters<typeof goto>[1]): Promise<void> =>
  // Callers pass this app's own paths; the app has no base path to resolve.
  // eslint-disable-next-line svelte/no-navigation-without-resolve
  goto(viewHref(href), options).catch((error: unknown) => {
    if (!(error instanceof Error && /navigation aborted/i.test(error.message))) throw error;
  });

/** `goToView` without waiting for it. */
export const navigate = (href: string, options?: Parameters<typeof goto>[1]): void => {
  void goToView(href, options);
};
