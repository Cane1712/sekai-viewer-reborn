import { prefs } from "./prefs.svelte.js";
import { viewPath, type ViewSettings } from "#lib/view-query.js";

/** The settings the visitor's URLs carry (`#lib/view-query`). */
export const currentView = (): ViewSettings => ({
  region: prefs.current.region,
  spoiler: prefs.current.showUnreleased
});

/**
 * A path of this site with the visitor's `?region=` and `?spoiler=1` where its page or endpoint
 * reads them: for links opened as layers, preloads and `fetch`es of this site's endpoints.
 */
export const viewHref = (href: string): string =>
  viewPath(
    href,
    typeof location === "undefined" ? "http://localhost/" : location.href,
    currentView()
  );
