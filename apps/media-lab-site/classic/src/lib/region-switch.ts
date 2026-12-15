// Where the app bar's region menu takes a page (paths without the base path). Pages other than
// readers and `?region=` pages stay, as the pickers follow the shared selection.
import { isPickerStoryType } from "#lib/story/story-picker.js";
import { isSupportedRegion, type SupportedRegion } from "#lib/region-selection.svelte.js";

export type RegionSwitchTarget =
  | {
      readonly kind: "story";
      /** The same story in the new region; check it exists before going there. */
      readonly path: string;
      /** The story type's picker, for a story the new region does not have. */
      readonly fallback: string;
    }
  | { readonly kind: "query"; readonly href: string }
  | { readonly kind: "none" };

/**
 * Pages whose server load reads `?region=`: the Live2D list names characters by region, and the
 * classic story selectors list the region's stories.
 */
const readsQueryRegion = (segments: readonly string[]): boolean =>
  (segments.length === 1 && segments[0] === "live2d") ||
  segments[0] === "storyreader" ||
  segments[0] === "storyreader-live2d";

export const regionSwitchTarget = (
  pathname: string,
  search: string,
  region: SupportedRegion
): RegionSwitchTarget => {
  const segments = pathname.split("/").filter(Boolean);
  const readerAt = segments[0] === "story-reader" ? 1 : segments[0] === "live2d" ? 2 : -1;
  const isReader =
    readerAt > 0 &&
    (readerAt === 1 || segments[1] === "story-reader") &&
    segments.length === readerAt + 3 &&
    isSupportedRegion(segments[readerAt]);
  if (isReader) {
    const next = [...segments];
    next[readerAt] = region;
    const storyType = segments[readerAt + 1]!;
    const pickerType = isPickerStoryType(storyType) ? storyType : "unit";
    return {
      kind: "story",
      path: `/${next.join("/")}${search}`,
      fallback: `/story-reader/${pickerType}?region=${region}`
    };
  }
  const query = new URLSearchParams(search);
  if (query.has("region") || readsQueryRegion(segments)) {
    query.set("region", region);
    return { kind: "query", href: `${pathname}?${query.toString()}` };
  }
  return { kind: "none" };
};
