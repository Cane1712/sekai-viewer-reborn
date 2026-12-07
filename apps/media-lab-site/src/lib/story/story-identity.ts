/**
 * Story identity codecs and pure resolution against raw master-data
 * collections (`sekai-master-db[-en|-tc|-kr|-cn]-diff`).
 *
 * Route `storyId` semantics per story type:
 * - unit:       `{unit}-{chapterNo}-{episodeNo}`   e.g. `idol-1-1`
 * - event:      `{eventId}-{episodeNo}`            e.g. `1-1`
 * - character:  `{characterId}`                    e.g. `1`
 * - card:       `{cardEpisodeId}`                  e.g. `1`
 * - area-talk:  `{actionSetId}`                    e.g. `1838`
 * - special:    `{specialStoryId}-{episodeNo}`     e.g. `2-1`
 */

import {
  areaTalkScenarioPath,
  cardStoryScenarioPath,
  characterProfileScenarioPath,
  collaborationWorldmapAreaImagePath,
  eventStoryScenarioPath,
  realityWorldmapAreaImagePath,
  specialStoryScenarioPath,
  spiritWorldmapAreaImagePath,
  unitStoryScenarioPath
} from "./story-urls";
import {
  localCharacterAvatarUrl,
  LOCAL_AVATAR_CHARACTER_ID_MAX,
  LOCAL_AVATAR_CHARACTER_ID_MIN
} from "./character-avatar";
import { resolveCardTrained } from "@platform/ui-shell/card-thumbnail";
import type { StoryRouteStoryType } from "#lib/live2d/story-route.js";

// ---------------------------------------------------------------------------
// Raw master-data shapes (story-relevant fields only)
// ---------------------------------------------------------------------------

export interface StoryUnitEpisode {
  id: number;
  chapterNo: number;
  episodeNo: number;
  episodeNoLabel?: string;
  title: string;
  assetbundleName: string;
  scenarioId: string;
  /** Unit story episode group (story line) this episode belongs to. */
  unitStoryEpisodeGroupId?: number;
  releaseConditionId?: number;
}

/**
 * Story line grouping for unit stories (`unitStoryEpisodeGroups.json`):
 * one `unitEpisodeCategory: "none"` group per regular unit, and five groups
 * for Virtual Singer — one per other unit's sekai, each with its `outline`.
 */
export interface StoryUnitEpisodeGroup {
  id: number;
  unit: string;
  unitEpisodeCategory: string;
  outline?: string;
  assetbundleName?: string;
}

export interface StoryUnitChapter {
  id: number;
  unit: string;
  chapterNo: number;
  title: string;
  assetbundleName: string;
  episodes: StoryUnitEpisode[];
}

export interface StoryUnitStory {
  unit: string;
  seq: number;
  chapters: StoryUnitChapter[];
}

export interface StoryEventEpisode {
  id: number;
  eventStoryId: number;
  episodeNo: number;
  title: string;
  assetbundleName: string;
  scenarioId: string;
  releaseConditionId?: number;
}

export interface StoryEventStory {
  id: number;
  eventId: number;
  assetbundleName: string;
  eventStoryEpisodes: StoryEventEpisode[];
}

export interface StoryEvent {
  id: number;
  name: string;
  /** `marathon` | `cheerful_carnival` | `world_bloom` (filters in the picker). */
  eventType?: string;
  /** Unit affiliation slug; `"none"` rows are unit-less ("mixed") events. */
  unit?: string;
  assetBundleName?: string;
  startAt?: number;
  endAt?: number;
}

export interface StoryCharacterProfile {
  characterId: number;
  scenarioId: string;
}

/** Card master-data row, story-picker fields only. */
export interface StoryCardSummary {
  id: number;
  /** In-game card title (`prefix`); `#id` when the row carries no name. */
  name: string;
  assetBundleName?: string;
  characterId?: number;
  characterName?: string;
  /** Card attribute (`cool`/`cute`/`happy`/`mysterious`/`pure`). */
  attr?: string;
  /** The API expands `cardRarityType` into a nested `cardRarity` record. */
  rarityType?: string;
  /** `"done"` when the card's only artwork is the trained variant. */
  initialSpecialTrainingStatus?: string;
  /** Unit of the card's character. */
  unit?: string;
  /** Support unit (`none` for cards without one). */
  supportUnit?: string;
}

export interface StoryCardEpisode {
  id: number;
  cardId: number;
  title: string;
  scenarioId: string;
  assetbundleName?: string;
  releaseConditionId?: number;
}

export interface StoryCard {
  id: number;
  characterId: number;
}

export interface StoryActionSet {
  id: number;
  areaId: number;
  scriptId?: string;
  scenarioId?: string;
  /** `character2ds.id` values; map them to game character ids for busts. */
  characterIds?: number[];
}

/** Area master-data row (`areas.json`), area-picker fields only. */
export interface StoryArea {
  id: number;
  assetBundleName?: string;
  /** `reality_world` | `spirit_world` (collaboration rows carry a label). */
  areaType?: string;
  name?: string;
  subName?: string;
  /** Collaboration banner label (e.g. "コラボ中！"). */
  label?: string;
}

export interface StorySpecialEpisode {
  id: number;
  episodeNo: number;
  title: string;
  assetbundleName: string;
  scenarioId: string;
}

export interface StorySpecialStory {
  id: number;
  title: string;
  assetbundleName: string;
  episodes: StorySpecialEpisode[];
}

export interface StoryGameCharacter {
  id: number;
  firstName: string;
  givenName: string;
  /** Unit slug (e.g. `light_sound`; `piapro` for the Virtual Singers). */
  unit?: string;
}

export interface StoryUnitProfile {
  unit: string;
  /** In-game display name (e.g. "Leo/need", "25時、ナイトコードで。"). */
  unitName: string;
  seq?: number;
}

/** Master-data collections the story feature consumes. */
export interface StoryMasterCollections {
  unitStories: StoryUnitStory[];
  eventStories: StoryEventStory[];
  events?: StoryEvent[];
  characterProfiles: StoryCharacterProfile[];
  cardEpisodes: StoryCardEpisode[];
  cards?: StoryCardSummary[];
  gameCharacters?: StoryGameCharacter[];
  areas?: StoryArea[];
  actionSets: StoryActionSet[];
  specialStories: StorySpecialStory[];
  unitProfiles?: StoryUnitProfile[];
  unitStoryEpisodeGroups?: StoryUnitEpisodeGroup[];
  /**
   * Requested collections the region reported as not synced (empty because
   * the region has no data yet, not because the entities do not exist).
   */
  unsyncedCollections?: readonly string[];
}

// ---------------------------------------------------------------------------
// storyId codecs
// ---------------------------------------------------------------------------

export type ParsedStoryId =
  | { kind: "unit"; unit: string; chapterNo: number; episodeNo: number }
  | { kind: "event"; eventId: number; episodeNo: number }
  | { kind: "character"; characterId: number }
  | { kind: "card"; cardEpisodeId: number }
  | { kind: "area-talk"; actionSetId: number }
  | { kind: "special"; specialStoryId: number; episodeNo: number };

const parseNumberPart = (value: string | undefined): number | null => {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
};

const parseUnitStoryId = (storyId: string): ParsedStoryId | null => {
  const parts = storyId.split("-");
  if (parts.length !== 3) return null;
  const [unit, chapterNo, episodeNo] = parts;
  if (!unit) return null;
  const chapter = parseNumberPart(chapterNo);
  const episode = parseNumberPart(episodeNo);
  if (chapter === null || episode === null) return null;
  return { kind: "unit", unit, chapterNo: chapter, episodeNo: episode };
};

/** `{first}-{episodeNo}` ids: event (`1-1`) and special (`2-1`). */
const parseTwoPartStoryId = (kind: "event" | "special", storyId: string): ParsedStoryId | null => {
  const parts = storyId.split("-");
  if (parts.length !== 2) return null;
  const first = parseNumberPart(parts[0]);
  const episodeNo = parseNumberPart(parts[1]);
  if (first === null || episodeNo === null) return null;
  return kind === "event"
    ? { kind: "event", eventId: first, episodeNo }
    : { kind: "special", specialStoryId: first, episodeNo };
};

/** Whole-string numeric ids: character / card / area-talk. */
const parseSingleNumberStoryId = (
  kind: "character" | "card" | "area-talk",
  storyId: string
): ParsedStoryId | null => {
  const id = parseNumberPart(storyId);
  if (id === null) return null;
  switch (kind) {
    case "character":
      return { kind: "character", characterId: id };
    case "card":
      return { kind: "card", cardEpisodeId: id };
    case "area-talk":
      return { kind: "area-talk", actionSetId: id };
  }
};

/** Parses a storyId for the given story type; `null` when malformed. */
export const parseStoryId = (
  storyType: StoryRouteStoryType,
  storyId: string
): ParsedStoryId | null => {
  switch (storyType) {
    case "unit":
      return parseUnitStoryId(storyId);
    case "event":
      return parseTwoPartStoryId("event", storyId);
    case "special":
      return parseTwoPartStoryId("special", storyId);
    case "character":
      return parseSingleNumberStoryId("character", storyId);
    case "card":
      return parseSingleNumberStoryId("card", storyId);
    case "area-talk":
      return parseSingleNumberStoryId("area-talk", storyId);
    default:
      return null;
  }
};

// ---------------------------------------------------------------------------
// Resolution
// ---------------------------------------------------------------------------

/** The content-site record a story belongs to. */
export interface StorySource {
  kind: "event" | "card" | "character";
  id: number;
}

export interface StoryResolution {
  /** Bucket-relative scenario JSON path. */
  scenarioPath: string;
  isCardStory: boolean;
  isActionSet: boolean;
  /** Bucket-relative banner image path, when the story type has one. */
  bannerPath?: string;
  chapterTitle?: string;
  episodeTitle?: string;
  /** The scenario id of the resolved episode (used for voice bundles). */
  scenarioId: string;
  /** Set for story types whose owner has a content-site detail page. */
  source?: StorySource;
}

/** Bucket-relative banner image for a unit story episode. */
export const unitEpisodeBannerPath = (
  chapterAssetbundleName: string,
  episodeAssetbundleName: string
): string => `story/episode_image/${chapterAssetbundleName}/${episodeAssetbundleName}.webp`;

export type StoryResolutionResult =
  | { status: "ok"; resolution: StoryResolution }
  | { status: "not-found" }
  | { status: "unsupported"; reason: string };

type UnitParsedStoryId = Extract<ParsedStoryId, { kind: "unit" }>;
type EventParsedStoryId = Extract<ParsedStoryId, { kind: "event" }>;
type CharacterParsedStoryId = Extract<ParsedStoryId, { kind: "character" }>;
type CardParsedStoryId = Extract<ParsedStoryId, { kind: "card" }>;
type AreaTalkParsedStoryId = Extract<ParsedStoryId, { kind: "area-talk" }>;
type SpecialParsedStoryId = Extract<ParsedStoryId, { kind: "special" }>;

const resolveUnitIdentity = (
  parsed: UnitParsedStoryId,
  collections: StoryMasterCollections
): StoryResolutionResult => {
  const unit = collections.unitStories.find((us) => us.unit === parsed.unit);
  const chapter = unit?.chapters.find((ch) => ch.chapterNo === parsed.chapterNo);
  const episode = chapter?.episodes.find((ep) => ep.episodeNo === parsed.episodeNo);
  if (!unit || !chapter || !episode) return { status: "not-found" };
  return {
    status: "ok",
    resolution: {
      scenarioPath: unitStoryScenarioPath(chapter.assetbundleName, episode.scenarioId),
      isCardStory: false,
      isActionSet: false,
      bannerPath: unitEpisodeBannerPath(chapter.assetbundleName, episode.assetbundleName),
      chapterTitle: chapter.title,
      episodeTitle: episode.title,
      scenarioId: episode.scenarioId
    }
  };
};

const resolveEventIdentity = (
  parsed: EventParsedStoryId,
  collections: StoryMasterCollections
): StoryResolutionResult => {
  const eventStory = collections.eventStories.find((es) => es.eventId === parsed.eventId);
  const episode = eventStory?.eventStoryEpisodes.find((ep) => ep.episodeNo === parsed.episodeNo);
  if (!eventStory || !episode) return { status: "not-found" };
  const eventName = collections.events?.find((e) => e.id === parsed.eventId)?.name;
  return {
    status: "ok",
    resolution: {
      scenarioPath: eventStoryScenarioPath(eventStory.assetbundleName, episode.scenarioId),
      isCardStory: false,
      isActionSet: false,
      bannerPath: `event_story/${eventStory.assetbundleName}/episode_image/${episode.assetbundleName}.webp`,
      chapterTitle: eventName ?? "",
      episodeTitle: episode.title,
      scenarioId: episode.scenarioId,
      source: { kind: "event", id: parsed.eventId }
    }
  };
};

const resolveCharacterIdentity = (
  parsed: CharacterParsedStoryId,
  collections: StoryMasterCollections
): StoryResolutionResult => {
  const profile = collections.characterProfiles.find((cp) => cp.characterId === parsed.characterId);
  if (!profile) return { status: "not-found" };
  return {
    status: "ok",
    resolution: {
      scenarioPath: characterProfileScenarioPath(profile.scenarioId),
      isCardStory: false,
      isActionSet: false,
      episodeTitle: undefined,
      scenarioId: profile.scenarioId,
      source: { kind: "character", id: parsed.characterId }
    }
  };
};

const resolveCardIdentity = (
  parsed: CardParsedStoryId,
  collections: StoryMasterCollections,
  region: string
): StoryResolutionResult => {
  const episode = collections.cardEpisodes.find((ce) => ce.id === parsed.cardEpisodeId);
  if (!episode) return { status: "not-found" };
  // Regions other than jp ship episodes without their own bundle name; the
  // card's bundle in the same region is the story's home (same as the legacy
  // viewer). Never borrowed from another region.
  const assetbundleName =
    episode.assetbundleName ??
    collections.cards?.find((card) => card.id === episode.cardId)?.assetBundleName;
  if (!assetbundleName) {
    return { status: "unsupported", reason: "card episode has no asset bundle" };
  }
  return {
    status: "ok",
    resolution: {
      scenarioPath: cardStoryScenarioPath(assetbundleName, episode.scenarioId, region as "jp"),
      isCardStory: true,
      isActionSet: false,
      bannerPath: `character/member_small/${assetbundleName}/card_normal.webp`,
      episodeTitle: episode.title,
      scenarioId: episode.scenarioId,
      source: { kind: "card", id: episode.cardId }
    }
  };
};

const resolveAreaTalkIdentity = (
  parsed: AreaTalkParsedStoryId,
  collections: StoryMasterCollections
): StoryResolutionResult => {
  const actionSet = collections.actionSets.find((as) => as.id === parsed.actionSetId);
  if (!actionSet) return { status: "not-found" };
  if (!actionSet.scenarioId) {
    return { status: "unsupported", reason: "action set has no scenario" };
  }
  return {
    status: "ok",
    resolution: {
      scenarioPath: areaTalkScenarioPath(actionSet.id, actionSet.scenarioId),
      isCardStory: false,
      isActionSet: true,
      scenarioId: actionSet.scenarioId
    }
  };
};

const resolveSpecialIdentity = (
  parsed: SpecialParsedStoryId,
  collections: StoryMasterCollections
): StoryResolutionResult => {
  const story = collections.specialStories.find((sp) => sp.id === parsed.specialStoryId);
  const episode = story?.episodes.find((ep) => ep.episodeNo === parsed.episodeNo);
  if (!story || !episode) return { status: "not-found" };
  return {
    status: "ok",
    resolution: {
      scenarioPath: specialStoryScenarioPath(
        story.assetbundleName,
        episode.assetbundleName,
        episode.scenarioId
      ),
      isCardStory: false,
      isActionSet: false,
      chapterTitle: story.title,
      episodeTitle: episode.title,
      scenarioId: episode.scenarioId
    }
  };
};

/**
 * Resolves a validated route identity against the story's master-data
 * collections. Pure: no network access.
 */
export const resolveStoryIdentity = (
  storyType: StoryRouteStoryType,
  storyId: string,
  collections: StoryMasterCollections,
  region: string
): StoryResolutionResult => {
  const parsed = parseStoryId(storyType, storyId);
  if (!parsed) return { status: "unsupported", reason: "malformed story id" };

  switch (parsed.kind) {
    case "unit":
      return resolveUnitIdentity(parsed, collections);
    case "event":
      return resolveEventIdentity(parsed, collections);
    case "character":
      return resolveCharacterIdentity(parsed, collections);
    case "card":
      return resolveCardIdentity(parsed, collections, region);
    case "area-talk":
      return resolveAreaTalkIdentity(parsed, collections);
    case "special":
      return resolveSpecialIdentity(parsed, collections);
  }
};

// ---------------------------------------------------------------------------
// Catalog (selector lists)
// ---------------------------------------------------------------------------

export interface StoryCatalogItem {
  storyId: string;
  label: string;
  sublabel?: string;
}

export interface StoryCatalogGroup {
  key: string;
  label: string;
  items: StoryCatalogItem[];
  /** Event type of the group's event (event groups only). */
  eventType?: string | null;
}

/**
 * Builds the slim story list for one story type. Raw master-data titles are
 * shown as-is (they are game data); groups give the selector structure.
 */
export const buildStoryCatalog = (
  storyType: StoryRouteStoryType,
  collections: StoryMasterCollections
): StoryCatalogGroup[] => {
  switch (storyType) {
    case "unit":
      return collections.unitStories
        .slice()
        .sort((a, b) => a.seq - b.seq)
        .map((unit) => ({
          key: unit.unit,
          // Group by the in-game unit name; fall back to the raw slug when
          // the unitProfiles table has not been fetched for this region.
          label:
            collections.unitProfiles?.find((profile) => profile.unit === unit.unit)?.unitName ??
            unit.unit,
          items: unit.chapters
            .slice()
            .sort((a, b) => a.chapterNo - b.chapterNo)
            .flatMap((chapter) =>
              chapter.episodes
                .slice()
                .sort((a, b) => a.episodeNo - b.episodeNo)
                .map((episode) => ({
                  storyId: `${unit.unit}-${chapter.chapterNo}-${episode.episodeNo}`,
                  label: episode.title,
                  // In-game episode label (第1話 / Episode 1); the raw
                  // episodeNo stays in the storyId slug only.
                  sublabel: episode.episodeNoLabel ?? String(episode.episodeNo)
                }))
            )
        }));
    case "event":
      return collections.eventStories
        .slice()
        .sort((a, b) => a.eventId - b.eventId)
        .map((eventStory) => {
          const event = collections.events?.find((e) => e.id === eventStory.eventId);
          return {
            key: String(eventStory.eventId),
            label: event?.name ?? `#${eventStory.eventId}`,
            eventType: event?.eventType ?? null,
            items: eventStory.eventStoryEpisodes
              .slice()
              .sort((a, b) => a.episodeNo - b.episodeNo)
              .map((episode) => ({
                storyId: `${eventStory.eventId}-${episode.episodeNo}`,
                label: episode.title,
                sublabel: String(episode.episodeNo)
              }))
          };
        });
    case "character":
      return [
        {
          key: "character",
          label: "character",
          items: collections.characterProfiles
            .slice()
            .sort((a, b) => a.characterId - b.characterId)
            .map((profile) => ({
              storyId: String(profile.characterId),
              label: `#${profile.characterId}`
            }))
        }
      ];
    case "card": {
      const groups = new Map<number, StoryCatalogItem[]>();
      for (const episode of collections.cardEpisodes) {
        const bucket = Math.floor(episode.cardId / 100) * 100;
        const items = groups.get(bucket) ?? [];
        items.push({
          storyId: String(episode.id),
          label: episode.title,
          sublabel: `#${episode.cardId}`
        });
        groups.set(bucket, items);
      }
      return Array.from(groups.entries())
        .sort(([a], [b]) => a - b)
        .map(([bucket, items]) => ({
          key: String(bucket),
          label: `#${bucket}+`,
          items
        }));
    }
    case "area-talk": {
      const groups = new Map<number, StoryCatalogItem[]>();
      for (const actionSet of collections.actionSets) {
        if (!actionSet.scenarioId) continue;
        const items = groups.get(actionSet.areaId) ?? [];
        items.push({
          storyId: String(actionSet.id),
          label: actionSet.scriptId ?? actionSet.scenarioId,
          sublabel: String(actionSet.id)
        });
        groups.set(actionSet.areaId, items);
      }
      return Array.from(groups.entries())
        .sort(([a], [b]) => a - b)
        .map(([areaId, items]) => ({
          key: String(areaId),
          label: String(areaId),
          items
        }));
    }
    case "special":
      return collections.specialStories
        .slice()
        .sort((a, b) => a.id - b.id)
        .map((story) => ({
          key: String(story.id),
          label: story.title,
          items: story.episodes
            .slice()
            .sort((a, b) => a.episodeNo - b.episodeNo)
            .map((episode) => ({
              storyId: `${story.id}-${episode.episodeNo}`,
              label: episode.title,
              sublabel: String(episode.episodeNo)
            }))
        }));
    default:
      return [];
  }
};

// ---------------------------------------------------------------------------
// Card / character pickers (story picker)
// ---------------------------------------------------------------------------

/** One playable episode behind a card (side story 前/後編 or titled). */
export interface StoryCardEpisodeLink {
  storyId: string;
  label: string;
}

/** A card entry in the card story picker: art, names, and its episodes. */
export interface StoryCardPickerItem {
  cardId: number;
  cardName: string;
  characterId?: number;
  characterName?: string;
  /** Unit of the card's character. */
  unit?: string;
  /** Support unit of a Virtual Singer card; omitted otherwise. */
  supportUnit?: string;
  /** Bucket-relative landscape art path (trained art for trained-only cards). */
  normalArtPath?: string;
  /** Bucket-relative trained landscape art path, for 3★/4★ cards. */
  trainedArtPath?: string;
  attr?: string;
  rarityType?: string;
  initialSpecialTrainingStatus?: string;
  episodes: StoryCardEpisodeLink[];
}

/** One clickable episode of an event story (second picker level). */
export interface StoryEventEpisodeLink {
  storyId: string;
  label: string;
  sublabel: string;
  /**
   * Episode image path on the region bucket. The asset file name derives
   * from the story bundle plus the zero-padded episode number
   * (`event_story/{story}/episode_image/{story}_{NN}.webp`), not from the
   * episode's own assetbundleName.
   */
  bannerPath: string;
}

/**
 * Builds the playable episode links of one event's eventStories rows,
 * ordered by episode number. The rows come from a filtered
 * sekai-master-api query, so only the requested event is present.
 */
export const buildEventStoryEpisodeLinks = (
  stories: StoryEventStory[]
): StoryEventEpisodeLink[] => {
  const links: StoryEventEpisodeLink[] = [];
  for (const story of stories) {
    links.push(
      ...story.eventStoryEpisodes
        .slice()
        .sort((a, b) => a.episodeNo - b.episodeNo)
        .map((episode) => ({
          storyId: `${story.eventId}-${episode.episodeNo}`,
          label: episode.title,
          sublabel: String(episode.episodeNo),
          bannerPath: `event_story/${story.assetbundleName}/episode_image/${story.assetbundleName}_${String(episode.episodeNo).padStart(2, "0")}.webp`
        }))
    );
  }
  return links;
};

/**
 * Builds the card picker list for one page of cards: one entry per card
 * that has at least one card episode (story-less cards are skipped), with
 * card/character names from the `cards` rows (falls back to `#cardId`) and
 * the card art derived from the card's asset bundle (identical to the
 * episode's bundle) — trained-only cards resolve to their trained variant,
 * and 3★/4★ cards also carry their trained art.
 * `episodes` holds the cardEpisodes rows of just these cards, fetched per
 * page through the card_id filter.
 */
export const buildStoryCardPickerFromPage = (
  cards: StoryCardSummary[],
  episodes: StoryCardEpisode[]
): StoryCardPickerItem[] => {
  const episodesByCard = new Map<number, StoryCardEpisodeLink[]>();

  for (const episode of episodes) {
    const links = episodesByCard.get(episode.cardId) ?? [];
    links.push({
      storyId: String(episode.id),
      label: episode.title || `#${episode.id}`
    });
    episodesByCard.set(episode.cardId, links);
  }

  return cards
    .filter((card) => (episodesByCard.get(card.id) ?? []).length > 0)
    .map((card) => {
      const metadata = {
        rarityType: card.rarityType ?? null,
        initialSpecialTrainingStatus: card.initialSpecialTrainingStatus
      };
      // Same bundle name normalisation as the site's card art URLs.
      const assetBundleName = card.assetBundleName?.trim().replace(/^\/+|\/+$/g, "") ?? "";
      const artPath = (trained: boolean): string =>
        `character/member_small/${assetBundleName}/card_${resolveCardTrained(metadata, trained) ? "after_training" : "normal"}.webp`;
      const trainable = card.rarityType === "rarity_3" || card.rarityType === "rarity_4";
      const supportUnit =
        card.unit === "piapro" && card.supportUnit && card.supportUnit !== "none"
          ? card.supportUnit
          : undefined;
      return {
        cardId: card.id,
        cardName: card.name,
        ...(card.characterId !== undefined ? { characterId: card.characterId } : {}),
        ...(card.characterName ? { characterName: card.characterName } : {}),
        ...(card.unit ? { unit: card.unit } : {}),
        ...(supportUnit ? { supportUnit } : {}),
        ...(assetBundleName ? { normalArtPath: artPath(false) } : {}),
        ...(assetBundleName && trainable ? { trainedArtPath: artPath(true) } : {}),
        ...(card.attr ? { attr: card.attr } : {}),
        ...(card.rarityType ? { rarityType: card.rarityType } : {}),
        ...(card.initialSpecialTrainingStatus
          ? { initialSpecialTrainingStatus: card.initialSpecialTrainingStatus }
          : {}),
        episodes: (episodesByCard.get(card.id) ?? [])
          .slice()
          .sort((a, b) => Number(a.storyId) - Number(b.storyId))
      };
    });
};

/** A character entry in the character story picker: avatar, name, story. */
export interface StoryCharacterPickerItem {
  characterId: number;
  storyId: string;
  /** Resolved game character name; `null` when the id is unknown. */
  name: string | null;
  /** App-relative local bust URL; `null` shows a generic avatar. */
  avatarUrl: string | null;
  /** Unit slug from `gameCharacters`; `null` when unknown. */
  unit: string | null;
}

/**
 * Builds the character picker list from the character profile stories,
 * resolving names and units against `gameCharacters` and avatars against
 * the local bust thumbnails.
 */
export const buildStoryCharacterPicker = (
  collections: StoryMasterCollections
): StoryCharacterPickerItem[] =>
  collections.characterProfiles
    .slice()
    .sort((a, b) => a.characterId - b.characterId)
    .map((profile) => {
      const gameCharacter = collections.gameCharacters?.find((gc) => gc.id === profile.characterId);
      const name =
        [gameCharacter?.firstName, gameCharacter?.givenName].filter(Boolean).join(" ").trim() ||
        null;
      return {
        characterId: profile.characterId,
        storyId: String(profile.characterId),
        name,
        avatarUrl: localCharacterAvatarUrl(profile.characterId),
        unit: gameCharacter?.unit || null
      };
    });

/** One playable area talk inside an area. */
export interface StoryAreaTalk {
  storyId: string;
  scenarioId?: string;
  scriptId?: string;
  /** Game character ids (1-26) appearing in the talk, sorted. */
  characterIds: number[];
}

/** An area entry in the area-talk picker: names, art, and its talks. */
export interface StoryAreaTalkCard {
  areaId: number;
  name: string | null;
  subName?: string;
  /** Bucket-relative world-map thumbnail path; null shows a generic tile. */
  thumbnailPath: string | null;
  talks: StoryAreaTalk[];
}

/**
 * Builds the area-talk picker: one card per area that has playable talks,
 * with names from `areas` and world-map thumbnails following the legacy
 * sekai-viewer path rules (reality areas map to the seven shared sheets,
 * collaboration areas carry their own bundle). `characterIds` on action
 * sets are `character2ds.id` values, so pass the 2D-id → game-character-id
 * map to resolve talk casts; without it the casts stay empty.
 */
export const buildStoryAreaTalkPicker = (
  collections: StoryMasterCollections,
  gameCharacterIdBy2dId?: Map<number, number>
): StoryAreaTalkCard[] => {
  const areas = collections.areas ?? [];
  const areasById = new Map(areas.map((area) => [area.id, area]));

  let realitySeq = 0;
  const realitySeqById = new Map<number, number>();
  for (const area of areas) {
    if (area.areaType === "reality_world") {
      realitySeq += 1;
      realitySeqById.set(area.id, realitySeq);
    }
  }

  const talksByArea = new Map<number, StoryAreaTalk[]>();
  for (const actionSet of collections.actionSets) {
    if (!actionSet.scenarioId) continue;
    const gameCharacterIds = Array.from(
      new Set(
        (actionSet.characterIds ?? [])
          .map((character2dId) => gameCharacterIdBy2dId?.get(character2dId))
          .filter(
            (characterId): characterId is number =>
              characterId !== undefined &&
              characterId >= LOCAL_AVATAR_CHARACTER_ID_MIN &&
              characterId <= LOCAL_AVATAR_CHARACTER_ID_MAX
          )
      )
    ).sort((a, b) => a - b);
    const talks = talksByArea.get(actionSet.areaId) ?? [];
    talks.push({
      storyId: String(actionSet.id),
      scenarioId: actionSet.scenarioId,
      scriptId: actionSet.scriptId,
      characterIds: gameCharacterIds
    });
    talksByArea.set(actionSet.areaId, talks);
  }

  return Array.from(talksByArea.entries())
    .sort(([a], [b]) => a - b)
    .map(([areaId, talks]) => {
      const area = areasById.get(areaId);
      let thumbnailPath: string | null = null;
      if (area?.label && area.assetBundleName) {
        thumbnailPath = collaborationWorldmapAreaImagePath(area.assetBundleName, areaId);
      } else if (area && realitySeqById.has(areaId)) {
        thumbnailPath = realityWorldmapAreaImagePath(realitySeqById.get(areaId) as number);
      } else if (area) {
        thumbnailPath = spiritWorldmapAreaImagePath(areaId);
      }
      const sortedTalks = talks.slice().sort((a, b) => Number(a.storyId) - Number(b.storyId));
      return {
        areaId,
        name: area?.name ?? null,
        ...(area?.subName ? { subName: area.subName } : {}),
        thumbnailPath,
        talks: sortedTalks
      };
    });
};

// ---------------------------------------------------------------------------
// Unit story catalog (story picker)
// ---------------------------------------------------------------------------

/** One episode card in the unit story picker. */
export interface StoryUnitEpisodeCard {
  storyId: string;
  title: string;
  /** In-game episode label (第1話 / Episode 1); episodeNo otherwise. */
  sublabel?: string;
  /** Bucket-relative banner image path. */
  bannerPath: string;
}

/** A story line within a unit: its outline and episode cards. */
export interface StoryUnitEpisodeGroupCard {
  groupId: number;
  /** `"none"` for a regular unit's main line; otherwise the unit slug whose
   * sekai the Virtual Singer line is set in. */
  categoryUnit: string;
  outline?: string;
  episodes: StoryUnitEpisodeCard[];
}

/** A unit entry in the story picker: icon/name plus its story lines. */
export interface StoryUnitCatalogEntry {
  unit: string;
  unitName: string;
  groups: StoryUnitEpisodeGroupCard[];
}

/**
 * Groups a unit's episodes into story lines via `unitStoryEpisodeGroupId`
 * and the `unitStoryEpisodeGroups` collection (Virtual Singer resolves to
 * five lines, one per other unit's sekai; regular units to a single main
 * line). Falls back to one synthetic line when the collection is missing.
 */
export const buildUnitStoryCatalog = (
  collections: StoryMasterCollections
): StoryUnitCatalogEntry[] => {
  const unitNameBySlug = new Map(
    (collections.unitProfiles ?? []).map((profile) => [profile.unit, profile.unitName])
  );

  return collections.unitStories
    .slice()
    .sort((a, b) => a.seq - b.seq)
    .map((unitStory) => {
      const groupRows = (collections.unitStoryEpisodeGroups ?? [])
        .filter((group) => group.unit === unitStory.unit)
        .slice()
        .sort((a, b) => a.id - b.id);

      const episodesByGroupId = new Map<number, StoryUnitEpisodeCard[]>();
      for (const chapter of unitStory.chapters.slice().sort((a, b) => a.chapterNo - b.chapterNo)) {
        for (const episode of chapter.episodes.slice().sort((a, b) => a.episodeNo - b.episodeNo)) {
          const groupId = episode.unitStoryEpisodeGroupId ?? 0;
          const cards = episodesByGroupId.get(groupId) ?? [];
          cards.push({
            storyId: `${unitStory.unit}-${chapter.chapterNo}-${episode.episodeNo}`,
            title: episode.title,
            sublabel: episode.episodeNoLabel ?? String(episode.episodeNo),
            bannerPath: unitEpisodeBannerPath(chapter.assetbundleName, episode.assetbundleName)
          });
          episodesByGroupId.set(groupId, cards);
        }
      }

      const toGroupCard = (
        groupId: number,
        categoryUnit: string,
        outline?: string
      ): StoryUnitEpisodeGroupCard => ({
        groupId,
        categoryUnit,
        ...(outline ? { outline } : {}),
        episodes: episodesByGroupId.get(groupId) ?? []
      });

      const groups =
        groupRows.length > 0
          ? groupRows.map((row) => toGroupCard(row.id, row.unitEpisodeCategory, row.outline))
          : [
              {
                groupId: 0,
                categoryUnit: "none",
                episodes: Array.from(episodesByGroupId.values()).flat()
              }
            ];

      return {
        unit: unitStory.unit,
        unitName: unitNameBySlug.get(unitStory.unit) ?? unitStory.unit,
        groups: groups.filter((group) => group.episodes.length > 0)
      };
    });
};
