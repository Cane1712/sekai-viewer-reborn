// Story selector levels, tiles and breadcrumb names, built on the server from the master API.
import { withBase } from "#classic/paths.js";
import type { StoryRouteRegion } from "#media-lab/lib/live2d/story-route.js";
import { normalizePrimaryRegion } from "#media-lab/lib/region-selection.svelte.js";
import { localCharacterAvatarUrl } from "#media-lab/lib/story/character-avatar.js";
import {
  type ClassicCrumb,
  type ClassicReaderKind,
  type SelectorLevel,
  type SelectorTile,
  type ClassicStoryCategory,
  readerHref,
  readerTitleKeys,
  selectorHref,
  withRegion
} from "#classic/story/classic-story.js";
import {
  fetchCardEpisodesByCardIds,
  fetchEventStoriesByEvent,
  fetchStoryCollection,
  fetchStoryCollections
} from "#media-lab/lib/story/master-data-client.server.js";
import {
  fetchEventStoryOutline,
  fetchStoryCardSummary,
  fetchStoryCardsByCharacter
} from "#classic/server/story/master-data-extras.server.js";
import type {
  StoryActionSet,
  StoryArea,
  StoryCharacterProfile,
  StoryEvent,
  StoryGameCharacter,
  StorySpecialStory,
  StoryUnitProfile,
  StoryUnitStory
} from "#media-lab/lib/story/story-identity.js";
import { getStoryAssetBase } from "#media-lab/lib/story/story-resolver.server.js";
import {
  applyEventFilter,
  parseCardFilter,
  parseEventFilter,
  parseSelectorLimit,
  SELECTOR_EVENT_UNITS
} from "#classic/story/selector-filter.js";
import {
  collaborationWorldmapAreaImagePath,
  createStoryRegionAssetUrls,
  realityWorldmapAreaImagePath,
  spiritWorldmapAreaImagePath
} from "#media-lab/lib/story/story-urls.js";

/**
 * The region a selector page reads: `?region=`, else the default region. No cookie is read, so
 * the page is the same for every visitor; the page moves a visitor with another saved region to
 * its `?region=` address in the browser.
 */
export const selectorRegion = (url: URL): StoryRouteRegion =>
  normalizePrimaryRegion(url.searchParams.get("region"));

/** The selector level does not exist (unknown event, unit, card, ...). */
export class SelectorNotFoundError extends Error {
  constructor() {
    super("Story selector level not found");
  }
}

interface LevelContext {
  kind: ClassicReaderKind;
  region: StoryRouteRegion;
  fetch: typeof fetch;
  now: number;
  /** The page query: the event list and card level read their filter from it. */
  searchParams: URLSearchParams;
}

/** A drill-down link; a page opened with `?region=` passes it on, so the next level keeps it. */
const levelHref = (
  ctx: LevelContext,
  category: ClassicStoryCategory,
  ...segments: (string | number)[]
): string =>
  withRegion(
    selectorHref(ctx.kind, category, ...segments),
    ctx.searchParams.has("region") ? ctx.region : undefined
  );

const assetUrl = (region: StoryRouteRegion, path: string): string =>
  createStoryRegionAssetUrls(getStoryAssetBase, region).region(path);

const characterName = (character: StoryGameCharacter | undefined, id: number): string =>
  [character?.firstName, character?.givenName].filter(Boolean).join(" ").trim() || `#${id}`;

const unitLogoUrl = (unit: string): string | null =>
  ["idol", "light_sound", "piapro", "school_refusal", "street", "theme_park"].includes(unit)
    ? withBase(`/logos/logo_${unit}.png`)
    : null;

// The master table's row order, which puts Virtual Singer last.
const classicUnitOrder = [
  "light_sound",
  "idol",
  "street",
  "theme_park",
  "school_refusal",
  "piapro"
];

const unitOrder = (profile: StoryUnitProfile): number => {
  const index = classicUnitOrder.indexOf(profile.unit);
  return index === -1 ? classicUnitOrder.length : index;
};

const areaName = (area: StoryArea | undefined, areaId: number): string =>
  area?.name ? (area.subName ? `${area.name}-${area.subName}` : area.name) : `#${areaId}`;

const notFound = (): never => {
  throw new SelectorNotFoundError();
};

const eventLevel = async (ctx: LevelContext, segments: string[]): Promise<SelectorLevel> => {
  const events = await fetchStoryCollection<StoryEvent[]>(ctx.region, "events", {
    fetch: ctx.fetch
  });
  if (segments.length === 0) {
    const filter = parseEventFilter(ctx.searchParams);
    const limit = parseSelectorLimit(ctx.searchParams);
    const profiles = await fetchStoryCollection<StoryUnitProfile[]>(ctx.region, "unitProfiles", {
      fetch: ctx.fetch
    }).catch((): StoryUnitProfile[] => []);
    const matching = applyEventFilter(
      events.filter((event) => (event.startAt ?? 0) <= ctx.now),
      filter
    );
    const tiles = matching.slice(0, limit).map((event) => ({
      key: String(event.id),
      href: levelHref(ctx, "eventStory", event.id),
      title: event.name,
      contentKey: `event_name:${event.id}`,
      imageUrl: event.assetBundleName
        ? assetUrl(
            ctx.region,
            `event_story/${event.assetBundleName}/screen_image/banner_event_story.webp`
          )
        : null
    }));
    return {
      trail: [],
      layout: "default",
      imageAspect: "16 / 9",
      tiles,
      filter: {
        kind: "event",
        value: filter,
        total: matching.length,
        shown: tiles.length,
        // The mixed option has no logo; the panel names it.
        unitOptions: SELECTOR_EVENT_UNITS.filter((unit) => unit !== "mixed").map((unit) => ({
          value: unit,
          label: profiles.find((profile) => profile.unit === unit)?.unitName ?? unit,
          src: unitLogoUrl(unit)
        }))
      }
    };
  }
  const eventId = Number(segments[0]);
  const [stories, outline] = await Promise.all([
    fetchEventStoriesByEvent(ctx.region, eventId, { fetch: ctx.fetch }),
    fetchEventStoryOutline(ctx.region, eventId, { fetch: ctx.fetch }).catch(() => undefined)
  ]);
  const story = stories.find((row) => row.eventId === eventId);
  if (!story) return notFound();
  const event = events.find((row) => row.id === eventId);
  return {
    trail: [event?.name ?? `#${eventId}`],
    trailKeys: [event ? `event_name:${eventId}` : undefined],
    outline,
    layout: "default",
    imageAspect: "16 / 9",
    tiles: story.eventStoryEpisodes
      .slice()
      .sort((a, b) => a.episodeNo - b.episodeNo)
      .map((episode) => ({
        key: String(episode.id),
        href: readerHref(ctx.kind, ctx.region, "event", `${eventId}-${episode.episodeNo}`),
        title: episode.title,
        contentKey: `event_story_episode_title:${story.id}-${episode.episodeNo}`,
        imageUrl: assetUrl(
          ctx.region,
          `event_story/${story.assetbundleName}/episode_image/${episode.assetbundleName}.webp`
        )
      }))
  };
};

const unitLevel = async (ctx: LevelContext, segments: string[]): Promise<SelectorLevel> => {
  const collections = await fetchStoryCollections(ctx.region, ["unitProfiles", "unitStories"], {
    fetch: ctx.fetch
  });
  const profiles: StoryUnitProfile[] = collections.unitProfiles ?? [];
  if (segments.length === 0) {
    return {
      trail: [],
      layout: "default",
      tiles: profiles
        .slice()
        .sort((a, b) => unitOrder(a) - unitOrder(b) || (a.seq ?? 0) - (b.seq ?? 0))
        .filter((profile) => collections.unitStories.some((story) => story.unit === profile.unit))
        .map((profile) => ({
          key: profile.unit,
          href: levelHref(ctx, "unitStory", profile.unit),
          title: profile.unitName,
          contentKey: `unit_profile:${profile.unit}.name`,
          imageUrl: unitLogoUrl(profile.unit)
        }))
    };
  }
  const unit = segments[0];
  const story: StoryUnitStory | undefined = collections.unitStories.find(
    (row) => row.unit === unit
  );
  if (!story) return notFound();
  const unitName = profiles.find((profile) => profile.unit === unit)?.unitName ?? unit;
  const chapters = story.chapters.slice().sort((a, b) => a.chapterNo - b.chapterNo);
  if (segments.length === 1) {
    return {
      trail: [unitName],
      trailKeys: [`unit_profile:${unit}.name`],
      layout: "default",
      tiles: chapters.map((chapter) => ({
        key: String(chapter.id),
        href: levelHref(ctx, "unitStory", unit, chapter.chapterNo),
        title: chapter.title,
        contentKey: `unit_story_chapter_title:${unit}-${chapter.chapterNo}`
      }))
    };
  }
  const chapter = chapters.find((row) => row.chapterNo === Number(segments[1]));
  if (!chapter) return notFound();
  return {
    trail: [unitName, chapter.title],
    trailKeys: [
      `unit_profile:${unit}.name`,
      `unit_story_chapter_title:${unit}-${chapter.chapterNo}`
    ],
    layout: "default",
    tiles: chapter.episodes
      .slice()
      .sort((a, b) => a.episodeNo - b.episodeNo)
      .map((episode) => ({
        key: String(episode.id),
        href: readerHref(
          ctx.kind,
          ctx.region,
          "unit",
          `${unit}-${chapter.chapterNo}-${episode.episodeNo}`
        ),
        title: episode.title,
        contentKey: `unit_story_episode_title:${unit}-${chapter.chapterNo}-${episode.episodeNo}`,
        imageUrl: assetUrl(
          ctx.region,
          `story/episode_image/${chapter.assetbundleName}/${episode.assetbundleName}.webp`
        )
      }))
  };
};

const characterTiles = async (
  ctx: LevelContext,
  hrefFor: (characterId: number) => string
): Promise<SelectorTile[]> => {
  const collections = await fetchStoryCollections(
    ctx.region,
    ["characterProfiles", "gameCharacters"],
    { fetch: ctx.fetch }
  );
  const characters = collections.gameCharacters ?? [];
  return collections.characterProfiles
    .slice()
    .sort((a: StoryCharacterProfile, b: StoryCharacterProfile) => a.characterId - b.characterId)
    .map((profile) => ({
      key: String(profile.characterId),
      href: hrefFor(profile.characterId),
      title: characterName(
        characters.find((row) => row.id === profile.characterId),
        profile.characterId
      ),
      contentKey: `character_name:${profile.characterId}`,
      iconUrl: localCharacterAvatarUrl(profile.characterId)
    }));
};

const gameCharacterName = async (ctx: LevelContext, characterId: number): Promise<string> => {
  const characters = await fetchStoryCollection<StoryGameCharacter[]>(
    ctx.region,
    "gameCharacters",
    { fetch: ctx.fetch }
  );
  return characterName(
    characters.find((row) => row.id === characterId),
    characterId
  );
};

const charaLevel = async (ctx: LevelContext): Promise<SelectorLevel> => ({
  trail: [],
  layout: "default",
  tiles: await characterTiles(ctx, (characterId) =>
    readerHref(ctx.kind, ctx.region, "character", String(characterId))
  )
});

const cardLevel = async (ctx: LevelContext, segments: string[]): Promise<SelectorLevel> => {
  if (segments.length === 0) {
    return {
      trail: [],
      layout: "default",
      tiles: await characterTiles(ctx, (characterId) => levelHref(ctx, "cardStory", characterId))
    };
  }
  const characterId = Number(segments[0]);
  const name = await gameCharacterName(ctx, characterId);
  if (segments.length === 1) {
    const filter = parseCardFilter(ctx.searchParams);
    const limit = parseSelectorLimit(ctx.searchParams);
    const cards = await fetchStoryCardsByCharacter(
      ctx.region,
      characterId,
      { fetch: ctx.fetch },
      {
        rarities: filter.rarities,
        attrs: filter.attrs,
        skills: filter.skills,
        sortBy: filter.sortBy,
        sortOrder: filter.sortOrder,
        spoiler: filter.unreleased
      }
    );
    // The title search runs here so a card id matches too (the API searches names only).
    const needle = filter.q.toLowerCase().replace(/^#/, "");
    const matching = needle
      ? cards.filter(
          (card) => card.name.toLowerCase().includes(needle) || String(card.id) === needle
        )
      : cards;
    return {
      trail: [name],
      trailKeys: [`character_name:${characterId}`],
      layout: "default",
      filter: {
        kind: "card",
        value: filter,
        total: matching.length,
        shown: Math.min(limit, matching.length)
      },
      tiles: matching.slice(0, limit).map((card) => ({
        key: String(card.id),
        href: levelHref(ctx, "cardStory", characterId, card.id),
        title: card.name,
        contentKey: `card_prefix:${card.id}`,
        imageUrl: card.assetBundleName
          ? assetUrl(ctx.region, `character/member_small/${card.assetBundleName}/card_normal.webp`)
          : null
      }))
    };
  }
  const cardId = Number(segments[1]);
  const [card, episodes] = await Promise.all([
    fetchStoryCardSummary(ctx.region, cardId, { fetch: ctx.fetch }),
    fetchCardEpisodesByCardIds(ctx.region, [cardId], { fetch: ctx.fetch })
  ]);
  if (!card || card.characterId !== characterId) return notFound();
  return {
    trail: [name, card.name],
    trailKeys: [`character_name:${characterId}`, `card_prefix:${card.id}`],
    layout: "default",
    tiles: episodes
      .filter((episode) => episode.cardId === cardId)
      .sort((a, b) => a.id - b.id)
      .map((episode) => ({
        key: String(episode.id),
        href: readerHref(ctx.kind, ctx.region, "card", String(episode.id)),
        title: episode.title,
        contentKey: `card_episode_title:${episode.title}`
      }))
  };
};

/** Area cards in order: collaboration, other spirit areas, reality areas. */
const areaTiles = (ctx: LevelContext, areas: StoryArea[]): SelectorTile[] => {
  const tile = (area: StoryArea, imagePath: string | null): SelectorTile => ({
    key: String(area.id),
    href: levelHref(ctx, "areaTalk", area.id),
    title: areaName(area, area.id),
    contentKey: `area_name:${area.id}`,
    imageUrl: imagePath ? assetUrl(ctx.region, imagePath) : null
  });
  const collaboration = areas
    .filter((area) => area.label && area.assetBundleName)
    .map((area) =>
      tile(area, collaborationWorldmapAreaImagePath(area.assetBundleName as string, area.id))
    );
  const spirit = areas
    .filter((area) => area.areaType === "spirit_world" && !area.label)
    .map((area) => tile(area, spiritWorldmapAreaImagePath(area.id)));
  const reality = areas
    .filter((area) => area.areaType === "reality_world")
    .map((area, index) => tile(area, realityWorldmapAreaImagePath(index + 1)));
  return [...collaboration, ...spirit, ...reality];
};

const areaTalkLevel = async (ctx: LevelContext, segments: string[]): Promise<SelectorLevel> => {
  const areas = await fetchStoryCollection<StoryArea[]>(ctx.region, "areas", {
    fetch: ctx.fetch
  });
  if (segments.length === 0) {
    return { trail: [], layout: "default", stretch: true, tiles: areaTiles(ctx, areas) };
  }
  const areaId = Number(segments[0]);
  const area = areas.find((row) => row.id === areaId);
  if (!area) return notFound();
  const [actionSets, character2ds, characters] = await Promise.all([
    fetchStoryCollection<StoryActionSet[]>(ctx.region, "actionSets", { fetch: ctx.fetch }),
    fetchStoryCollection<{ id: number; characterType?: string; characterId: number }[]>(
      ctx.region,
      "character2ds",
      { fetch: ctx.fetch }
    ),
    fetchStoryCollection<StoryGameCharacter[]>(ctx.region, "gameCharacters", {
      fetch: ctx.fetch
    })
  ]);
  const gameCharacterBy2dId = new Map(
    character2ds
      .filter((row) => row.characterType === "game_character")
      .map((row) => [row.id, row.characterId])
  );
  const tileCharacters: Record<string, number[]> = {};
  const tiles = actionSets
    .filter((actionSet) => actionSet.areaId === areaId && actionSet.scenarioId)
    .sort((a, b) => a.id - b.id)
    .map((actionSet) => {
      const characterIds = (actionSet.characterIds ?? [])
        .map((id) => gameCharacterBy2dId.get(id))
        .filter((id): id is number => id !== undefined);
      tileCharacters[String(actionSet.id)] = characterIds;
      return {
        key: String(actionSet.id),
        href: readerHref(ctx.kind, ctx.region, "area-talk", String(actionSet.id)),
        avatars: characterIds.map((characterId) => ({
          characterId,
          url: localCharacterAvatarUrl(characterId)
        }))
      };
    });
  return {
    trail: [areaName(area, areaId)],
    trailKeys: [`area_name:${areaId}`],
    layout: "talk",
    tiles,
    tileCharacters,
    characterOptions: characters
      .slice()
      .sort((a, b) => a.id - b.id)
      .map((character) => ({
        id: character.id,
        name: characterName(character, character.id),
        avatarUrl: localCharacterAvatarUrl(character.id)
      }))
  };
};

const specialLevel = async (ctx: LevelContext, segments: string[]): Promise<SelectorLevel> => {
  const stories = await fetchStoryCollection<StorySpecialStory[]>(ctx.region, "specialStories", {
    fetch: ctx.fetch
  });
  if (segments.length === 0) {
    return {
      trail: [],
      layout: "default",
      tiles: stories
        .slice()
        .sort((a, b) => b.id - a.id)
        .map((story) => ({
          key: String(story.id),
          href: levelHref(ctx, "specialStory", story.id),
          title: story.title
        }))
    };
  }
  const storyId = Number(segments[0]);
  const story = stories.find((row) => row.id === storyId);
  if (!story) return notFound();
  return {
    trail: [story.title],
    layout: "default",
    tiles: story.episodes
      .slice()
      .sort((a, b) => a.episodeNo - b.episodeNo)
      .map((episode) => ({
        key: String(episode.id),
        href: readerHref(ctx.kind, ctx.region, "special", `${storyId}-${episode.episodeNo}`),
        title: episode.title
      }))
  };
};

/**
 * Throws `SelectorNotFoundError` for an unknown parent (event, unit, chapter, card, area, special
 * story); other failures propagate as master-data errors.
 */
export const loadSelectorLevel = (
  category: ClassicStoryCategory,
  segments: string[],
  options: {
    kind: ClassicReaderKind;
    region: StoryRouteRegion;
    fetch: typeof fetch;
    now?: number;
    searchParams?: URLSearchParams;
  }
): Promise<SelectorLevel> => {
  const ctx: LevelContext = {
    kind: options.kind,
    region: options.region,
    fetch: options.fetch,
    now: options.now ?? Date.now(),
    searchParams: options.searchParams ?? new URLSearchParams()
  };
  switch (category) {
    case "eventStory":
      return eventLevel(ctx, segments);
    case "unitStory":
      return unitLevel(ctx, segments);
    case "charaStory":
      return charaLevel(ctx);
    case "cardStory":
      return cardLevel(ctx, segments);
    case "areaTalk":
      return areaTalkLevel(ctx, segments);
    case "specialStory":
      return specialLevel(ctx, segments);
  }
};

/**
 * Breadcrumbs of a reader page below the category crumb: the drill-down levels (linked) and the
 * story itself. Falls back to the plain story title when the lookups fail. The reader names its
 * region in the path, so every link keeps it.
 */
export const buildReaderTrail = async (options: {
  kind: ClassicReaderKind;
  region: StoryRouteRegion;
  storyType: string;
  storyId: string;
  chapterTitle?: string;
  episodeTitle?: string;
  sourceId?: number;
  episodeTitleKey?: string;
  fetch: typeof fetch;
}): Promise<ClassicCrumb[]> => {
  const { kind, region, storyType, storyId } = options;
  const titleKeys = readerTitleKeys(options);
  const ctx: LevelContext = {
    kind,
    region,
    fetch: options.fetch,
    now: Date.now(),
    searchParams: new URLSearchParams({ region })
  };
  const episode: ClassicCrumb = {
    label: options.episodeTitle || storyId,
    ...(titleKeys.episode ? { contentKey: titleKeys.episode } : {})
  };
  try {
    switch (storyType) {
      case "event": {
        const [eventId] = storyId.split("-");
        return [
          {
            label: options.chapterTitle || `#${eventId}`,
            href: levelHref(ctx, "eventStory", eventId),
            ...(options.chapterTitle ? { contentKey: `event_name:${eventId}` } : {})
          },
          episode
        ];
      }
      case "unit": {
        const [unit, chapterNo] = storyId.split("-");
        const profiles = await fetchStoryCollection<StoryUnitProfile[]>(region, "unitProfiles", {
          fetch: options.fetch
        });
        return [
          {
            label: profiles.find((profile) => profile.unit === unit)?.unitName ?? unit,
            href: levelHref(ctx, "unitStory", unit),
            contentKey: `unit_profile:${unit}.name`
          },
          {
            label: options.chapterTitle || chapterNo,
            href: levelHref(ctx, "unitStory", unit, chapterNo),
            ...(options.chapterTitle
              ? { contentKey: `unit_story_chapter_title:${unit}-${chapterNo}` }
              : {})
          },
          episode
        ];
      }
      case "character":
      case "profile":
        return [
          {
            label: await gameCharacterName(ctx, Number(storyId)),
            contentKey: `character_name:${Number(storyId)}`
          }
        ];
      case "card": {
        if (options.sourceId === undefined) return [episode];
        const card = await fetchStoryCardSummary(region, options.sourceId, {
          fetch: options.fetch
        });
        if (!card?.characterId) return [episode];
        return [
          {
            label: await gameCharacterName(ctx, card.characterId),
            href: levelHref(ctx, "cardStory", card.characterId),
            contentKey: `character_name:${card.characterId}`
          },
          {
            label: card.name,
            href: levelHref(ctx, "cardStory", card.characterId, card.id),
            contentKey: `card_prefix:${card.id}`
          },
          episode
        ];
      }
      case "area-talk": {
        const [actionSets, areas] = await Promise.all([
          fetchStoryCollection<StoryActionSet[]>(region, "actionSets", { fetch: options.fetch }),
          fetchStoryCollection<StoryArea[]>(region, "areas", { fetch: options.fetch })
        ]);
        const areaId = actionSets.find((row) => row.id === Number(storyId))?.areaId;
        if (areaId === undefined) return [{ label: storyId }];
        return [
          {
            label: areaName(
              areas.find((area) => area.id === areaId),
              areaId
            ),
            href: levelHref(ctx, "areaTalk", areaId),
            contentKey: `area_name:${areaId}`
          },
          { label: storyId }
        ];
      }
      case "special": {
        const [specialId] = storyId.split("-");
        return [
          {
            label: options.chapterTitle || `#${specialId}`,
            href: levelHref(ctx, "specialStory", specialId)
          },
          episode
        ];
      }
      default:
        return [episode];
    }
  } catch {
    return [episode];
  }
};
