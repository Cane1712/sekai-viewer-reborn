import { navIndex } from "#lib/nav.js";

export type NavDirection = "forward" | "back";

/**
 * Which way a page change slides: toward a later navigation entry is forward, toward an earlier
 * one back. History steps follow their direction (`delta`); pages outside the entries go
 * forward.
 */
export const navDirection = (fromPath: string, toPath: string, delta?: number): NavDirection => {
  if (delta !== undefined && delta !== 0) return delta < 0 ? "back" : "forward";
  const from = navIndex(fromPath);
  const to = navIndex(toPath);
  return from >= 0 && to >= 0 && to < from ? "back" : "forward";
};

/** Whether a navigation changes the page enough to animate (not only the query or hash). */
export const changesPage = (fromPath: string | undefined, toPath: string | undefined): boolean =>
  fromPath !== undefined && toPath !== undefined && fromPath !== toPath;
