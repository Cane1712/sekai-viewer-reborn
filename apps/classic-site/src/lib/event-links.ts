// Event story links: the Story Reader (text) and its Live2D reader.
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import { withBase } from "#classic/paths.js";
import { getEventStoryReaderHref } from "#classic/site-links.js";

const isId = (value: string): boolean => /^[1-9][0-9]*$/.test(value);

export const eventStoryTextHref = (region: SupportedRegion, eventId: string): string | null =>
  getEventStoryReaderHref(region, eventId);

/**
 * `/storyreader-live2d/eventStory/<event>`, at the current address of the Live2D reader (the
 * first episode, as the text link opens).
 */
export const eventStoryLive2dHref = (region: SupportedRegion, eventId: string): string | null =>
  isId(eventId) ? withBase(`/live2d/story-reader/${region}/event/${eventId}-1`) : null;
