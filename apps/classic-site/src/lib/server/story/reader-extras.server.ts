// What the reader pages show beyond Reborn's reader load, read from the same cached master data:
// breadcrumbs, unlock condition, title translation keys, and the neighbouring episodes of every
// story type (Reborn's load names them for unit stories only).
import type { StoryRouteRegion } from "#media-lab/lib/live2d/story-route.js";
import {
  fetchEventStoriesByEvent,
  fetchStoryCollection
} from "#media-lab/lib/story/master-data-client.server.js";
import type {
  StoryActionSet,
  StoryCardEpisode,
  StoryCharacterProfile,
  StoryMasterCollections,
  StorySpecialStory,
  StoryUnitStory
} from "#media-lab/lib/story/story-identity.js";
import type { StoryNeighbors } from "#media-lab/lib/story/story-neighbors.js";
import { buildReaderTrail } from "#classic/server/story/classic-selector.server.js";
import { loadReleaseConditionSentence } from "#classic/server/story/release-condition.server.js";
import type { ClassicCrumb, ClassicReaderKind } from "#classic/story/classic-story.js";
import { readerTitleKeys } from "#classic/story/classic-story.js";
import { resolveStoryNeighbors } from "#classic/story/story-neighbors.js";

type Fetch = typeof fetch;

export interface ReaderExtras {
  trail: ClassicCrumb[];
  releaseCondition: string | null;
  titleKeys: { chapter?: string; episode?: string };
  neighbors: StoryNeighbors | null;
}

const quiet = <T>(promise: Promise<T>, fallback: T): Promise<T> => promise.catch(() => fallback);

/** The collections the neighbours of `storyType` are read from (Reborn caches each). */
const neighbourCollections = async (
  region: StoryRouteRegion,
  storyType: string,
  storyId: string,
  fetchFn: Fetch
): Promise<Partial<StoryMasterCollections> | null> => {
  const options = { fetch: fetchFn };
  switch (storyType) {
    case "unit":
      return {
        unitStories: await fetchStoryCollection<StoryUnitStory[]>(region, "unitStories", options)
      };
    case "event": {
      const eventId = Number(storyId.split("-")[0]);
      return { eventStories: await fetchEventStoriesByEvent(region, eventId, options) };
    }
    case "special":
      return {
        specialStories: await fetchStoryCollection<StorySpecialStory[]>(
          region,
          "specialStories",
          options
        )
      };
    case "card":
      return {
        cardEpisodes: await fetchStoryCollection<StoryCardEpisode[]>(
          region,
          "cardEpisodes",
          options
        )
      };
    case "character":
      return {
        characterProfiles: await fetchStoryCollection<StoryCharacterProfile[]>(
          region,
          "characterProfiles",
          options
        )
      };
    case "area-talk":
      return {
        actionSets: await fetchStoryCollection<StoryActionSet[]>(region, "actionSets", options)
      };
    default:
      return null;
  }
};

/**
 * The episode's `releaseConditions` id and, for an event episode, its title's translation key
 * (keyed by the event story's id, which the route does not carry).
 */
const episodeFacts = async (
  region: StoryRouteRegion,
  storyType: string,
  storyId: string,
  collections: Partial<StoryMasterCollections> | null
): Promise<{ releaseConditionId?: number; episodeTitleKey?: string }> => {
  switch (storyType) {
    case "unit": {
      const [unit, chapterNo, episodeNo] = storyId.split("-");
      const episode = collections?.unitStories
        ?.find((story) => story.unit === unit)
        ?.chapters.find((chapter) => chapter.chapterNo === Number(chapterNo))
        ?.episodes.find((row) => row.episodeNo === Number(episodeNo));
      return { releaseConditionId: episode?.releaseConditionId };
    }
    case "event": {
      const [eventId, episodeNo] = storyId.split("-").map(Number);
      const story = collections?.eventStories?.find((row) => row.eventId === eventId);
      const episode = story?.eventStoryEpisodes.find((row) => row.episodeNo === episodeNo);
      return {
        releaseConditionId: episode?.releaseConditionId,
        ...(story ? { episodeTitleKey: `event_story_episode_title:${story.id}-${episodeNo}` } : {})
      };
    }
    case "card": {
      const episode = collections?.cardEpisodes?.find((row) => row.id === Number(storyId));
      return { releaseConditionId: episode?.releaseConditionId };
    }
    default:
      return {};
  }
};

export const loadReaderExtras = async (options: {
  kind: ClassicReaderKind;
  identity: { region: StoryRouteRegion; storyType: string; storyId: string };
  story?: { chapterTitle?: string; episodeTitle?: string } | null;
  sourceId?: number;
  /** Reborn's neighbours; kept when it found some. */
  neighbors?: StoryNeighbors | null;
  fetch: Fetch;
}): Promise<ReaderExtras> => {
  const { kind, identity, story } = options;
  const collections = await quiet(
    neighbourCollections(identity.region, identity.storyType, identity.storyId, options.fetch),
    null
  );
  const facts = await episodeFacts(
    identity.region,
    identity.storyType,
    identity.storyId,
    collections
  );
  const [trail, releaseCondition] = await Promise.all([
    buildReaderTrail({
      kind,
      region: identity.region,
      storyType: identity.storyType,
      storyId: identity.storyId,
      chapterTitle: story?.chapterTitle,
      episodeTitle: story?.episodeTitle,
      sourceId: options.sourceId,
      episodeTitleKey: facts.episodeTitleKey,
      fetch: options.fetch
    }),
    loadReleaseConditionSentence(identity.region, facts.releaseConditionId, {
      fetch: options.fetch
    })
  ]);
  const known = options.neighbors;
  const neighbors =
    known && (known.previous || known.next)
      ? known
      : collections && (identity.storyType as string) !== "profile"
        ? resolveStoryNeighbors(
            identity.storyType as Parameters<typeof resolveStoryNeighbors>[0],
            identity.storyId,
            collections as StoryMasterCollections
          )
        : null;
  return {
    trail,
    releaseCondition,
    titleKeys: readerTitleKeys({
      ...identity,
      chapterTitle: story?.chapterTitle,
      episodeTitle: story?.episodeTitle,
      episodeTitleKey: facts.episodeTitleKey
    }),
    neighbors
  };
};
