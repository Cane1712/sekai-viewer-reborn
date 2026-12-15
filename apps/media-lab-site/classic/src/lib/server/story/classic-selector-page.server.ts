import { error, redirect } from "@sveltejs/kit";
import {
  classicLeafStory,
  isClassicSelectorLevel,
  readerHref,
  type ClassicReaderKind,
  type ClassicStoryCategory,
  type SelectorLevel
} from "#classic/story/classic-story.js";
import {
  loadSelectorLevel,
  SelectorNotFoundError,
  selectorRegion
} from "#classic/server/story/classic-selector.server.js";

export interface SelectorPageData {
  kind: ClassicReaderKind;
  category: ClassicStoryCategory;
  segments: string[];
  level: SelectorLevel | null;
}

/** A leaf path redirects to the story's reader route; any shorter path is a selector level. */
export const loadSelectorPage = async (
  kind: ClassicReaderKind,
  category: ClassicStoryCategory,
  event: {
    params: { path?: string };
    url: URL;
    fetch: typeof fetch;
    request?: Request;
  }
): Promise<SelectorPageData> => {
  const segments = (event.params.path ?? "").split("/").filter(Boolean);
  const region = selectorRegion(event.url);

  const leaf = classicLeafStory(category, segments);
  if (leaf) redirect(307, readerHref(kind, region, leaf.storyType, leaf.storyId));
  if (!isClassicSelectorLevel(category, segments)) error(404, "Story selector level not found");

  try {
    const level = await loadSelectorLevel(category, segments, {
      kind,
      region,
      fetch: event.fetch,
      searchParams: event.url.searchParams
    });
    // Titles and path names are translated in the browser (#classic/story/content-translation).
    return { kind, category, segments, level };
  } catch (cause) {
    if (cause instanceof SelectorNotFoundError) error(404, "Story selector level not found");
    console.error("Failed to load the story selector:", cause);
    return { kind, category, segments, level: null };
  }
};
