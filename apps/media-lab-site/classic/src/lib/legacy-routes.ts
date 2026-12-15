// Redirects for the original viewer's media addresses: `/l2d` to `/live2d`, and addresses that
// name one story to the reader pages. The story selectors stay at their addresses. Paths here
// have no base path; the server hook strips and adds it.
import type { PickerStoryType } from "#lib/story/story-picker.js";
import { isSupportedRegion, type SupportedRegion } from "#lib/region-selection.svelte.js";

export const classicCategoryStoryType = {
  eventStory: "event",
  unitStory: "unit",
  charaStory: "character",
  cardStory: "card",
  areaTalk: "area-talk",
  specialStory: "special"
} as const satisfies Record<string, PickerStoryType>;

export type ClassicStoryCategory = keyof typeof classicCategoryStoryType;

/** Listed but never opened. */
const disabledCategory = "liveTalk";

const isClassicStoryCategory = (value: string): value is ClassicStoryCategory =>
  Object.hasOwn(classicCategoryStoryType, value);

/** Number of path segments after the category that name one story (the leaf). */
const leafDepth: Record<ClassicStoryCategory, number> = {
  eventStory: 2,
  unitStory: 3,
  charaStory: 1,
  cardStory: 3,
  areaTalk: 2,
  specialStory: 2
};

const isIndex = (value: string | undefined): value is string =>
  value !== undefined && value.length > 0 && value.length <= 9 && /^[0-9]+$/.test(value);

const isSlug = (value: string | undefined): value is string =>
  value !== undefined && value.length > 0 && value.length <= 64 && /^[a-z_]+$/.test(value);

/**
 * The Reborn story id a selector leaf names (`eventStory/120/1` is event story `120-1`), or
 * `null` when the segments do not name one story of the category.
 */
export const classicLeafStory = (
  category: ClassicStoryCategory,
  segments: readonly string[]
): { storyType: PickerStoryType; storyId: string } | null => {
  if (segments.length !== leafDepth[category]) return null;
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

const isStorySegment = (value: string | undefined): value is string =>
  value !== undefined && value.length > 0 && value.length <= 64 && /^[A-Za-z0-9_-]+$/.test(value);

export type LegacyRedirect = {
  /** The new path, without the base path, query included. */
  readonly location: string;
  /**
   * Whether the target depends on the visitor's saved region (a selector leaf without
   * `?region=`), so the answer must not be cached for everyone.
   */
  readonly personal: boolean;
};

const decode = (segment: string): string | null => {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
};

/**
 * Where an old address moved, or `null` when `pathname` is not one (or names nothing, which then
 * answers 404). `preferredRegion` is asked only for a selector leaf without `?region=`.
 */
export const getLegacyRedirect = (
  pathname: string,
  search: string,
  preferredRegion: () => SupportedRegion
): LegacyRedirect | null => {
  // The router decodes route parameters, so an encoded segment must match here as it would
  // there; otherwise the selector page would answer the leaf without the saved region.
  const parts = pathname.split("/").filter(Boolean).map(decode);
  if (!parts.every((part): part is string => part !== null)) return null;
  const [root, ...rest] = parts;
  const fixed = (path: string): LegacyRedirect => ({
    location: `${path}${search}`,
    personal: false
  });

  if (root === "l2d") {
    if (rest.length === 0) return fixed("/live2d");
    return rest.length === 1 ? fixed(`/live2d/${encodeURIComponent(rest[0]!)}`) : null;
  }

  if (root !== "storyreader" && root !== "storyreader-live2d") return null;
  const readerBase = root === "storyreader" ? "/story-reader" : "/live2d/story-reader";
  if (rest.length === 0) return null;

  // The deep link the content site built: `/storyreader/<region>/<type>/<id>`.
  const [first, ...segments] = rest as [string, ...string[]];
  if (isSupportedRegion(first)) {
    const [storyType, storyId] = segments;
    return segments.length === 2 && isStorySegment(storyType) && isStorySegment(storyId)
      ? fixed(`${readerBase}/${first}/${storyType}/${storyId}`)
      : null;
  }

  const query = new URLSearchParams(search);
  const asked = query.get("region");
  const askedRegion = asked !== null && isSupportedRegion(asked) ? asked : null;
  const toStory = (base: string, storyType: string, storyId: string): LegacyRedirect => ({
    location: `${base}/${askedRegion ?? preferredRegion()}/${storyType}/${storyId}${search}`,
    personal: askedRegion === null
  });

  if (first === "mysekaiTalk") {
    // Only the text reader reads talks.
    if (segments.length === 1 && isIndex(segments[0])) {
      return toStory("/story-reader", "mysekai-talk", segments[0]);
    }
    if (segments.length === 0 && root === "storyreader-live2d") {
      return fixed("/storyreader/mysekaiTalk");
    }
    return null;
  }
  if (first === disabledCategory) return fixed(`/${root}`);
  if (!isClassicStoryCategory(first)) return null;

  const leaf = classicLeafStory(first, segments);
  // A drill-down level (or a path that names nothing) is the selector page's to answer.
  return leaf ? toStory(readerBase, leaf.storyType, leaf.storyId) : null;
};
