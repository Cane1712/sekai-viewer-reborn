import type { StoryRouteStoryType } from "#media-lab/lib/live2d/story-route.js";
import { parseStoryId, type StoryMasterCollections } from "#media-lab/lib/story/story-identity.js";

export interface StoryNeighbor {
  storyId: string;
  title: string;
}

export interface StoryNeighbors {
  previous: StoryNeighbor | null;
  next: StoryNeighbor | null;
}

export const noStoryNeighbors: StoryNeighbors = { previous: null, next: null };

type Episode = StoryNeighbor;

const around = (episodes: Episode[], storyId: string): StoryNeighbors => {
  const index = episodes.findIndex((episode) => episode.storyId === storyId);
  if (index < 0) return noStoryNeighbors;
  return { previous: episodes[index - 1] ?? null, next: episodes[index + 1] ?? null };
};

const unitEpisodes = (storyId: string, collections: StoryMasterCollections): Episode[] => {
  const parsed = parseStoryId("unit", storyId);
  if (parsed?.kind !== "unit") return [];
  const unit = (collections.unitStories ?? []).find((story) => story.unit === parsed.unit);
  if (!unit) return [];
  return [...unit.chapters]
    .sort((a, b) => a.chapterNo - b.chapterNo)
    .flatMap((chapter) =>
      [...chapter.episodes]
        .sort((a, b) => a.episodeNo - b.episodeNo)
        .map((episode) => ({
          storyId: `${unit.unit}-${chapter.chapterNo}-${episode.episodeNo}`,
          title: `${chapter.title} · ${episode.title}`
        }))
    );
};

const eventEpisodes = (storyId: string, collections: StoryMasterCollections): Episode[] => {
  const parsed = parseStoryId("event", storyId);
  if (parsed?.kind !== "event") return [];
  const story = (collections.eventStories ?? []).find((row) => row.eventId === parsed.eventId);
  if (!story) return [];
  return [...story.eventStoryEpisodes]
    .sort((a, b) => a.episodeNo - b.episodeNo)
    .map((episode) => ({
      storyId: `${parsed.eventId}-${episode.episodeNo}`,
      title: `${episode.episodeNo} - ${episode.title}`
    }));
};

const specialEpisodes = (storyId: string, collections: StoryMasterCollections): Episode[] => {
  const parsed = parseStoryId("special", storyId);
  if (parsed?.kind !== "special") return [];
  const story = (collections.specialStories ?? []).find((row) => row.id === parsed.specialStoryId);
  if (!story) return [];
  return [...story.episodes]
    .sort((a, b) => a.episodeNo - b.episodeNo)
    .map((episode) => ({
      storyId: `${story.id}-${episode.episodeNo}`,
      title: episode.title
    }));
};

const cardEpisodes = (storyId: string, collections: StoryMasterCollections): Episode[] => {
  const parsed = parseStoryId("card", storyId);
  if (parsed?.kind !== "card") return [];
  const all = collections.cardEpisodes ?? [];
  const current = all.find((episode) => episode.id === parsed.cardEpisodeId);
  if (!current) return [];
  return all
    .filter((episode) => episode.cardId === current.cardId)
    .sort((a, b) => a.id - b.id)
    .map((episode) => ({ storyId: String(episode.id), title: episode.title }));
};

const characterEpisodes = (collections: StoryMasterCollections): Episode[] =>
  [...(collections.characterProfiles ?? [])]
    .sort((a, b) => a.characterId - b.characterId)
    .map((profile) => ({ storyId: String(profile.characterId), title: "" }));

const areaTalkEpisodes = (storyId: string, collections: StoryMasterCollections): Episode[] => {
  const parsed = parseStoryId("area-talk", storyId);
  if (parsed?.kind !== "area-talk") return [];
  const all = collections.actionSets ?? [];
  const current = all.find((actionSet) => actionSet.id === parsed.actionSetId);
  if (!current) return [];
  return all
    .filter((actionSet) => actionSet.areaId === current.areaId && actionSet.scenarioId)
    .sort((a, b) => a.id - b.id)
    .map((actionSet) => ({ storyId: String(actionSet.id), title: `#${actionSet.id}` }));
};

/**
 * Adjacent episodes in the reading order of the story's own list: unit chapters then episodes,
 * the episodes of one event or special story, the episodes of one card, the character profiles
 * by character, and the talks of one area. Titles are game data; a profile has none.
 */
export const resolveStoryNeighbors = (
  storyType: StoryRouteStoryType,
  storyId: string,
  collections: StoryMasterCollections
): StoryNeighbors => {
  switch (storyType) {
    case "unit":
      return around(unitEpisodes(storyId, collections), storyId);
    case "event":
      return around(eventEpisodes(storyId, collections), storyId);
    case "special":
      return around(specialEpisodes(storyId, collections), storyId);
    case "card":
      return around(cardEpisodes(storyId, collections), storyId);
    case "character":
      return around(characterEpisodes(collections), storyId);
    case "area-talk":
      return around(areaTalkEpisodes(storyId, collections), storyId);
    default:
      return noStoryNeighbors;
  }
};
