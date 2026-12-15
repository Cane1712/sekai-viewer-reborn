// The classic pages come from the three Reborn apps. Which app a page belongs to decides its
// Reborn dictionaries and the Reborn site the Classic | Reborn switch goes to.

export type RebornApp = "content" | "tools" | "mediaLab";

/** First path segments of the tools pages: the original viewer's and today's. */
const toolsSegments: ReadonlySet<string> = new Set([
  "eventtracker",
  "music_recommend",
  "event_calc",
  "eventanalyzer",
  "tracker",
  "music-recommender"
]);

/** First path segments of the media lab pages: the original viewer's and today's. */
const mediaLabSegments: ReadonlySet<string> = new Set([
  "l2d",
  "storyreader",
  "storyreader-live2d",
  "chibi",
  "live2d",
  "story-reader"
]);

/**
 * The Reborn app a page belongs to, by the first segment of its path (base path removed, as
 * decoded by the caller when it must match the router); content for everything else.
 */
export const rebornAppOfSegment = (segment: string | undefined): RebornApp => {
  if (segment !== undefined && toolsSegments.has(segment)) return "tools";
  if (segment !== undefined && mediaLabSegments.has(segment)) return "mediaLab";
  return "content";
};

/** The Reborn app a pathname (base path removed) belongs to. */
export const rebornAppOf = (pathname: string): RebornApp =>
  rebornAppOfSegment(pathname.split("/").find((segment) => segment.length > 0));
