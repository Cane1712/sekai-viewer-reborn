import type { StoryRouteRegion, StoryRouteStoryType } from "#media-lab/lib/live2d/story-route.js";
import { normalizePrimaryRegion } from "#media-lab/lib/region-selection.svelte.js";
import type { PickerStoryType } from "#media-lab/lib/story/story-picker.js";
import { withBase } from "#classic/paths.js";
import type { CardSelectorFilter, EventSelectorFilter } from "#classic/story/selector-filter.js";

/**
 * Story selector categories in display order. The first six are drill-down categories of both
 * readers; `mysekaiTalk` has its own filtered list in the text reader only; `liveTalk` is
 * disabled everywhere.
 */
export const classicStoryCategoryOrder = [
  "eventStory",
  "unitStory",
  "charaStory",
  "cardStory",
  "areaTalk",
  "specialStory",
  "mysekaiTalk",
  "liveTalk"
] as const;

export type ClassicStoryCategoryName = (typeof classicStoryCategoryOrder)[number];

export const classicStoryCategories = [
  "eventStory",
  "unitStory",
  "charaStory",
  "cardStory",
  "areaTalk",
  "specialStory"
] as const;

export type ClassicStoryCategory = (typeof classicStoryCategories)[number];

export const isClassicStoryCategory = (value: string): value is ClassicStoryCategory =>
  (classicStoryCategories as readonly string[]).includes(value);

export const isCategoryEnabled = (
  kind: ClassicReaderKind,
  category: ClassicStoryCategoryName
): boolean => isClassicStoryCategory(category) || (kind === "text" && category === "mysekaiTalk");

/** `mysekai-talk` is text-only. */
export type ReaderStoryType = StoryRouteStoryType | "mysekai-talk";

export const categoryStoryType: Record<ClassicStoryCategory, PickerStoryType> = {
  eventStory: "event",
  unitStory: "unit",
  charaStory: "character",
  cardStory: "card",
  areaTalk: "area-talk",
  specialStory: "special"
};

/** The category a route story type is listed under (profile reads as character). */
export const storyTypeCategory = (
  storyType: StoryRouteStoryType | string
): ClassicStoryCategory | "mysekaiTalk" => {
  switch (storyType) {
    case "mysekai-talk":
      return "mysekaiTalk";
    case "event":
      return "eventStory";
    case "character":
    case "profile":
      return "charaStory";
    case "card":
      return "cardStory";
    case "area-talk":
      return "areaTalk";
    case "special":
      return "specialStory";
    default:
      return "unitStory";
  }
};

/** Number of path segments after the category that name one story (the leaf). */
export const classicLeafDepth: Record<ClassicStoryCategory, number> = {
  eventStory: 2,
  unitStory: 3,
  charaStory: 1,
  cardStory: 3,
  areaTalk: 2,
  specialStory: 2
};

export type ClassicReaderKind = "text" | "live2d";

export const readerBasePath = (kind: ClassicReaderKind): string =>
  kind === "live2d" ? "/storyreader-live2d" : "/storyreader";

export const selectorHref = (
  kind: ClassicReaderKind,
  category?: ClassicStoryCategoryName,
  ...segments: (string | number)[]
): string =>
  withBase(
    [readerBasePath(kind), ...(category ? [category] : []), ...segments.map(String)].join("/")
  );

/**
 * A selector address that keeps `region`. Without it the selector shows the default region, or
 * moves a visitor with another saved region to that region's list.
 */
export const withRegion = (href: string, region: StoryRouteRegion | undefined): string =>
  region ? `${href}?region=${region}` : href;

/** The region a selector page was opened with (`?region=`), which its links pass on. */
export const askedRegion = (
  searchParams: Pick<URLSearchParams, "get">
): StoryRouteRegion | undefined => {
  const value = searchParams.get("region");
  return value === null ? undefined : normalizePrimaryRegion(value);
};

/**
 * Reader address of one story, on Reborn's reader paths; the `/storyreader/<region>/<type>/<id>`
 * deep link redirects there.
 */
export const readerHref = (
  kind: ClassicReaderKind,
  region: StoryRouteRegion,
  storyType: ReaderStoryType,
  storyId: string
): string =>
  withBase(`${kind === "live2d" ? "/live2d" : ""}/story-reader/${region}/${storyType}/${storyId}`);

const isIndex = (value: string | undefined): value is string =>
  value !== undefined && value.length > 0 && value.length <= 9 && /^[0-9]+$/.test(value);

const isSlug = (value: string | undefined): value is string =>
  value !== undefined && value.length > 0 && value.length <= 64 && /^[a-z_]+$/.test(value);

/**
 * Maps a leaf path (`eventStory/120/1`, `cardStory/3/250/512`, ...) to the route story type and
 * id; `null` when the segments do not name a story of that category.
 */
export const classicLeafStory = (
  category: ClassicStoryCategory,
  segments: readonly string[]
): { storyType: PickerStoryType; storyId: string } | null => {
  if (segments.length !== classicLeafDepth[category]) return null;
  const [a, b, c] = segments;
  switch (category) {
    case "eventStory":
      return isIndex(a) && isIndex(b) ? { storyType: "event", storyId: `${a}-${b}` } : null;
    case "unitStory":
      return isSlug(a) && isIndex(b) && isIndex(c)
        ? { storyType: "unit", storyId: `${a}-${b}-${c}` }
        : null;
    case "charaStory":
      return isIndex(a) ? { storyType: "character", storyId: a } : null;
    case "cardStory":
      return isIndex(a) && isIndex(b) && isIndex(c) ? { storyType: "card", storyId: c } : null;
    case "areaTalk":
      return isIndex(a) && isIndex(b) ? { storyType: "area-talk", storyId: b } : null;
    case "specialStory":
      return isIndex(a) && isIndex(b) ? { storyType: "special", storyId: `${a}-${b}` } : null;
  }
};

export const isClassicSelectorLevel = (
  category: ClassicStoryCategory,
  segments: readonly string[]
): boolean => {
  if (segments.length >= classicLeafDepth[category]) return false;
  return segments.every((segment, index) =>
    category === "unitStory" && index === 0 ? isSlug(segment) : isIndex(segment)
  );
};

/** The last breadcrumb has no link. */
export interface ClassicCrumb {
  label: string;
  href?: string;
  /** `namespace:key` of the translated name. */
  contentKey?: string;
}

export interface SelectorTile {
  key: string;
  href: string;
  title?: string;
  /** `namespace:key` of the title's translation. */
  contentKey?: string;
  imageUrl?: string | null;
  iconUrl?: string | null;
  /** Character icons of an area talk, which has no title. */
  avatars?: { characterId: number; url: string | null }[];
}

export interface SelectorCharacterOption {
  id: number;
  name: string;
  avatarUrl: string | null;
}

export interface SelectorLevel {
  trail: string[];
  trailKeys?: (string | undefined)[];
  outline?: string;
  /** "talk" is the dense area-talk grid. */
  layout: "default" | "talk";
  tiles: SelectorTile[];
  /** Cards fill the row height with the title at the bottom; otherwise each keeps its own. */
  stretch?: boolean;
  imageAspect?: string;
  /** Area talk only. */
  characterOptions?: SelectorCharacterOption[];
  /** Area talk only: game character ids of each tile, by tile key. */
  tileCharacters?: Record<string, number[]>;
  /** Event list and card level only. */
  filter?: SelectorFilterState;
}

/** A filter option drawn as an icon (unit logos). */
export interface SelectorIconOption {
  value: string;
  label: string;
  src: string | null;
}

export type SelectorFilterState = (
  | { kind: "event"; value: EventSelectorFilter; unitOptions: SelectorIconOption[] }
  | { kind: "card"; value: CardSelectorFilter }
) & {
  total: number;
  /** Tiles rendered (the `limit` window). */
  shown: number;
};

export const selectorCrumbs = (options: {
  kind: ClassicReaderKind;
  rootLabel: string;
  category?: ClassicStoryCategoryName;
  categoryLabel?: string;
  segments?: readonly string[];
  trail?: readonly string[];
  trailKeys?: readonly (string | undefined)[];
  /** Kept in every link (see `withRegion`). */
  region?: StoryRouteRegion;
}): ClassicCrumb[] => {
  const href = (...path: Parameters<typeof selectorHref>): string =>
    withRegion(selectorHref(...path), options.region);
  const crumbs: ClassicCrumb[] = [{ label: options.rootLabel, href: href(options.kind) }];
  if (!options.category) return crumbs;
  const category = options.category;
  crumbs.push({
    label: options.categoryLabel ?? category,
    href: href(options.kind, category)
  });
  const segments = options.segments ?? [];
  segments.forEach((segment, index) => {
    crumbs.push({
      label: options.trail?.[index] ?? segment,
      href: href(options.kind, category, ...segments.slice(0, index + 1)),
      ...(options.trailKeys?.[index] ? { contentKey: options.trailKeys[index] } : {})
    });
  });
  return crumbs;
};

/**
 * Content keys for a reader page's chapter and episode titles, the same keys the selector tiles
 * and breadcrumbs use, so the heading follows the translation mode.
 */
export const readerTitleKeys = (options: {
  storyType: string;
  storyId: string;
  chapterTitle?: string;
  episodeTitle?: string;
  episodeTitleKey?: string;
}): { chapter?: string; episode?: string } => {
  const { storyType, storyId, chapterTitle, episodeTitle } = options;
  switch (storyType) {
    case "event":
      return episodeTitle && options.episodeTitleKey ? { episode: options.episodeTitleKey } : {};
    case "unit": {
      const [unit, chapterNo] = storyId.split("-");
      return {
        ...(chapterTitle ? { chapter: `unit_story_chapter_title:${unit}-${chapterNo}` } : {}),
        ...(episodeTitle ? { episode: `unit_story_episode_title:${storyId}` } : {})
      };
    }
    case "card":
      return episodeTitle ? { episode: `card_episode_title:${episodeTitle}` } : {};
    default:
      return {};
  }
};
