// Deep links from a card's side story into the Story Reader (text) and its Live2D reader.
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import { withBase } from "#classic/paths.js";
import { getCardStoryReaderHref } from "#classic/site-links.js";

const isId = (value: string | number | null | undefined): boolean =>
  value !== null && value !== undefined && /^[1-9][0-9]*$/.test(String(value));

export const cardStoryTextHref = (region: SupportedRegion, cardEpisodeId: string): string | null =>
  getCardStoryReaderHref(region, cardEpisodeId);

/**
 * `/storyreader-live2d/cardStory/<character>/<card>/<episode>`, at the current address of the
 * Live2D reader (`/live2d/story-reader/<region>/card/<episode>`).
 */
export const cardStoryLive2dHref = (
  region: SupportedRegion,
  characterId: number | null,
  cardId: string,
  cardEpisodeId: string
): string | null => {
  if (!isId(characterId) || !isId(cardId) || !isId(cardEpisodeId)) return null;
  return withBase(`/live2d/story-reader/${region}/card/${cardEpisodeId}`);
};
