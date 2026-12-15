// Links to pages that came from another Reborn app: the tracker and the recommender (tools), the
// story readers (media lab), and the event, card and character pages (content). Reborn's helpers
// (`#content/lib/tools-site.js`, `#content/lib/media-lab-site.js`, `#tools/lib/content-site.js`,
// `#media-lab/lib/content-site.js`) link the other Reborn site and hide the link while that
// site's URL is unset. On the classic site every page is local, so these build the same paths
// under the base path.
import type { SupportedRegion } from "#content/lib/domain/regions.js";
import type { StorySource } from "#media-lab/lib/story/story-identity.js";
import { withBase } from "./paths";

const isMasterDataId = (id: string): boolean => /^[1-9]\d*$/.test(id);

const isPositiveInteger = (id: number | null | undefined): id is number =>
  typeof id === "number" && Number.isSafeInteger(id) && id > 0;

/** The tracker has no CN data. */
const isTrackerRegion = (region: SupportedRegion): boolean =>
  region === "jp" || region === "tw" || region === "en" || region === "kr";

export const getStoryReaderHref = (): string => withBase("/story-reader");

/** Opens the first episode of the event story. */
export const getEventStoryReaderHref = (region: SupportedRegion, eventId: string): string | null =>
  isMasterDataId(eventId) ? withBase(`/story-reader/${region}/event/${eventId}-1`) : null;

/** `cardEpisodeId` is the master `cardEpisodes.id`, not the card id. */
export const getCardStoryReaderHref = (
  region: SupportedRegion,
  cardEpisodeId: string
): string | null =>
  isMasterDataId(cardEpisodeId) ? withBase(`/story-reader/${region}/card/${cardEpisodeId}`) : null;

/** `characterId` is the game character id that keys `characterProfiles`. */
export const getCharacterStoryReaderHref = (
  region: SupportedRegion,
  characterId: string
): string | null =>
  isMasterDataId(characterId) ? withBase(`/story-reader/${region}/character/${characterId}`) : null;

export const getEventTrackerSiteHref = (region: SupportedRegion): string | null =>
  isTrackerRegion(region) ? withBase(`/tracker/${region}`) : null;

export const getEventTrackerHref = (region: SupportedRegion, eventId: string): string | null => {
  const trackerHref = getEventTrackerSiteHref(region);
  return trackerHref ? `${trackerHref}?${new URLSearchParams({ eventId }).toString()}` : null;
};

export const getMusicRecommenderHref = (): string => withBase("/music-recommender");

/** The detail page of a tracked event. */
export const getEventHref = (region: string, eventId: number | null): string | null =>
  isPositiveInteger(eventId) ? withBase(`/event/${region}/${eventId}`) : null;

/** The event, card, or character detail page a story belongs to. */
export const getStorySourceHref = (
  region: string,
  source: StorySource | undefined
): string | null =>
  source && isPositiveInteger(source.id)
    ? withBase(`/${source.kind}/${region}/${source.id}`)
    : null;
