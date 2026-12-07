import type { StoryRouteIdentity } from "#lib/live2d/story-route.js";
import { isPickerStoryType, type PickerStoryType } from "./story-picker";
import type { StoryReaderMode } from "./story-reader-mode";

/** Reader address of a story in the given mode (text reader or Live2D player). */
export const storyReaderHref = (
  mode: StoryReaderMode,
  identity: Pick<StoryRouteIdentity, "region" | "storyType">,
  storyId: string
): string => {
  const path = `/story-reader/${identity.region}/${identity.storyType}/${storyId}`;
  return mode === "player" ? `/live2d${path}` : path;
};

/**
 * Picker story type the reader breadcrumb names and links back to; types
 * without a picker surface (profile) fall back to the unit list, matching
 * `readerBackPath`.
 */
export const readerCrumbStoryType = (storyType: string): PickerStoryType =>
  isPickerStoryType(storyType) ? storyType : "unit";

export interface ReaderHeadingInput {
  chapterTitle?: string;
  episodeTitle?: string;
  /** Reader mode title, the heading when master data resolved no title. */
  modeTitle: string;
  /** Optional mode label shown above a heading that is not the chapter's. */
  kicker?: string;
}

/**
 * Heading and eyebrow of the reader header: the episode title under its
 * chapter when both are known; otherwise the one known title (or the mode
 * title) under the mode label.
 */
export const readerHeading = ({
  chapterTitle,
  episodeTitle,
  modeTitle,
  kicker
}: ReaderHeadingInput): { eyebrow?: string; heading: string } => {
  if (chapterTitle && episodeTitle) return { eyebrow: chapterTitle, heading: episodeTitle };
  const title = chapterTitle || episodeTitle;
  if (title) return { eyebrow: kicker ?? modeTitle, heading: title };
  return { eyebrow: kicker, heading: modeTitle };
};
