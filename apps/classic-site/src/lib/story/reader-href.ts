// Reader and picker addresses of this build. Reborn's `storyReaderHref` (story-reader-header.ts)
// builds the player path by prefixing `/live2d` to the text path, which cannot carry a base path
// in front, so the classic pages build both here.
import { isPickerStoryType } from "#media-lab/lib/story/story-picker.js";
import { withBase } from "#classic/paths.js";

export type ReaderMode = "text" | "player";

export type ReaderIdentity = { readonly region: string; readonly storyType: string };

/** The reader page of a story in `mode`, under `basePath`. */
export const classicReaderHref = (
  mode: ReaderMode,
  identity: ReaderIdentity,
  storyId: string,
  basePath?: string
): string => {
  const path = `/story-reader/${identity.region}/${identity.storyType}/${storyId}`;
  return withBase(mode === "player" ? `/live2d${path}` : path, basePath);
};

/** The picker a reader returns to; types without a picker (profile) go to the unit list. */
export const classicPickerHref = (storyType: string, basePath?: string): string =>
  withBase(`/story-reader/${isPickerStoryType(storyType) ? storyType : "unit"}`, basePath);
