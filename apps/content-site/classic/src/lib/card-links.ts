// Deep links from a card's side story into the media lab's Story Reader (text) and its Live2D
// reader. Hidden (null) while the media lab site is not configured.
import { PUBLIC_MEDIA_LAB_SITE_BASE_URL } from "$app/env/public";
import type { SupportedRegion } from "#lib/domain/regions.js";
import { getCardStoryReaderHref } from "#lib/media-lab-site.js";
import { crossSiteHref } from "#classic/paths.js";

const isId = (value: string | number | null | undefined): boolean =>
  value !== null && value !== undefined && /^[1-9][0-9]*$/.test(String(value));

export const cardStoryTextHref = (region: SupportedRegion, cardEpisodeId: string): string | null =>
  getCardStoryReaderHref(region, cardEpisodeId);

/**
 * `/storyreader-live2d/cardStory/<character>/<card>/<episode>`, at the media lab's
 * current address of the Live2D reader (`/live2d/story-reader/<region>/card/<episode>`).
 */
export const cardStoryLive2dHref = (
  region: SupportedRegion,
  characterId: number | null,
  cardId: string,
  cardEpisodeId: string
): string | null => {
  if (!PUBLIC_MEDIA_LAB_SITE_BASE_URL?.trim()) return null;
  if (!isId(characterId) || !isId(cardId) || !isId(cardEpisodeId)) return null;
  return crossSiteHref(
    PUBLIC_MEDIA_LAB_SITE_BASE_URL,
    `/live2d/story-reader/${region}/card/${cardEpisodeId}`
  );
};
