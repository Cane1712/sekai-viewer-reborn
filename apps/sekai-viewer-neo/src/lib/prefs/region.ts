import { page } from "$app/state";
import { urlRegion } from "#lib/url-region.js";
import { playedRegionsFor, togglePlayedRegion, type Region } from "./prefs.js";
import { prefs } from "./prefs.svelte.js";
import { regionPick } from "./region-pick.svelte.js";

// The server and the spoiler switch never reach the server as cookies: pages and endpoints read
// them from their URL (`#lib/view-query`). The root layout moves the page in view to its new URL
// when one changes, which loads its data again.

/**
 * The server of what is in view: the address bar's (a shared link's, a card or an event open as
 * a layer over the page or as the page), else the visitor's.
 */
export const regionInView = (): Region =>
  urlRegion(page.shallow?.url ?? page.url) ?? prefs.current.region;

/** Switches the visitor's server; the page in view follows even when it is the saved one. */
export const setRegion = (region: Region): void => {
  prefs.set("region", region);
  regionPick.count += 1;
};

/** Settings › Spoilers: lists include unreleased content or leave it out. */
export const setShowUnreleased = (show: boolean): void => {
  prefs.set("showUnreleased", show);
};

/** Me › My servers: adds a server the visitor plays, or takes one out (one always stays). */
export const togglePlayed = (region: Region): void => {
  prefs.set("playedRegions", togglePlayedRegion(playedRegionsFor(prefs.current), region));
};
