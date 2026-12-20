import { playedRegionsFor, togglePlayedRegion, type Region } from "./prefs.js";
import { prefs } from "./prefs.svelte.js";

// The server and the spoiler switch never reach the server as cookies: pages and endpoints read
// them from their URL (`#lib/view-query`). The root layout moves the page in view to its new URL
// when one changes, which loads its data again.

/** Switches the visitor's server. */
export const setRegion = (region: Region): void => {
  prefs.set("region", region);
};

/** Settings › Spoilers: lists include unreleased content or leave it out. */
export const setShowUnreleased = (show: boolean): void => {
  prefs.set("showUnreleased", show);
};

/** Me › Your servers: adds a server the visitor plays, or takes one out (one always stays). */
export const togglePlayed = (region: Region): void => {
  prefs.set("playedRegions", togglePlayedRegion(playedRegionsFor(prefs.current), region));
};
