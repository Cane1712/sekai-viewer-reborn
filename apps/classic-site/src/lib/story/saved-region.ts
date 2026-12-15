// Selector pages are the same for every visitor: their server load reads `?region=` or the
// default region, never a cookie. A visitor with another saved region is moved to the page's
// `?region=` address after it opens.
import { goto } from "$app/navigation";
import { DEFAULT_PRIMARY_REGION } from "#media-lab/lib/region-selection.svelte.js";
import { readSavedRegion } from "#classic/settings/classic-settings.svelte.js";

type PageUrl = Pick<URL, "href"> & { searchParams: Pick<URLSearchParams, "get"> };

/** The address with the saved region, or null when the page already shows the right one. */
export const savedRegionHref = (current: PageUrl, saved: string): URL | null => {
  if (current.searchParams.get("region") !== null || saved === DEFAULT_PRIMARY_REGION) return null;
  const url = new URL(current.href);
  url.searchParams.set("region", saved);
  return url;
};

/** Call from `onMount`: replaces the history entry with the saved region's address. */
export const moveToSavedRegion = (current: PageUrl): void => {
  const target = savedRegionHref(current, readSavedRegion());
  if (!target) return;
  // The page's own address, already under the base.
  // eslint-disable-next-line svelte/no-navigation-without-resolve
  void goto(target, { replaceState: true });
};
