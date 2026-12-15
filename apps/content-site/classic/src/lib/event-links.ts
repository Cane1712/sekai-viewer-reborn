// Event story links: the media lab's Story Reader (text) and its Live2D reader.
// Hidden (null) while the media lab site is not configured.
import { PUBLIC_MEDIA_LAB_SITE_BASE_URL } from "$app/env/public";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { getEventStoryReaderHref } from "#lib/media-lab-site.js";
import { crossSiteHref } from "#classic/paths.js";

const isId = (value: string): boolean => /^[1-9][0-9]*$/.test(value);

export const eventStoryTextHref = (region: SupportedRegion, eventId: string): string | null =>
  getEventStoryReaderHref(region, eventId);

/**
 * `/storyreader-live2d/eventStory/<event>`, at the media lab's current address of the
 * Live2D reader (the first episode, as the text link opens).
 */
export const eventStoryLive2dHref = (region: SupportedRegion, eventId: string): string | null => {
  if (!PUBLIC_MEDIA_LAB_SITE_BASE_URL?.trim() || !isId(eventId)) return null;
  return crossSiteHref(
    PUBLIC_MEDIA_LAB_SITE_BASE_URL,
    `/live2d/story-reader/${region}/event/${eventId}-1`
  );
};
