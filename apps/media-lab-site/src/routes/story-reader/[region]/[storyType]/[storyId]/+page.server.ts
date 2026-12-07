import {
  fetchScenarioDocument,
  fetchStoryCharactersOrEmpty,
  getStoryAssetBase
} from "#lib/story/story-resolver.server.js";
import { resolveStoryPage } from "#lib/story/story-page-load.server.js";
import { createStoryRegionAssetUrls } from "#lib/story/story-urls.js";
import { buildVoiceCharacterLookup, flattenScenarioToRows } from "#lib/story/scenario-rows.js";
import type { PageServerLoad } from "./$types";

/**
 * Text-only StoryReader route. Resolves the story against raw master data,
 * fetches the scenario document server-side, and flattens it into
 * script-style rows. Row media URLs stay relative to the configured asset
 * base so the browser resolves them against whichever host it is on.
 */
export const load: PageServerLoad = async ({ params, fetch, url }) => {
  const page = await resolveStoryPage(params, fetch, url.origin);
  if (!page.ready) return page.page;
  const { identity } = page;

  const { resolution } = page.value;
  // Client-facing URLs keep the configured (possibly relative) asset base.
  const pageUrls = createStoryRegionAssetUrls(getStoryAssetBase, identity.region);

  try {
    const [scenarioData, characters] = await Promise.all([
      fetchScenarioDocument(page.value.urls, resolution.scenarioPath, fetch),
      fetchStoryCharactersOrEmpty(identity.region, fetch)
    ]);

    const voiceCharacters = buildVoiceCharacterLookup(characters);
    const document_ = flattenScenarioToRows(scenarioData, characters, voiceCharacters, {
      isCardStory: resolution.isCardStory,
      isActionSet: resolution.isActionSet
    });

    const rows = document_.rows.map((row) => {
      switch (row.kind) {
        case "background":
          return { ...row, imageUrl: pageUrls.region(row.imagePath) };
        case "bgm":
          return { ...row, url: pageUrls.region(row.path) };
        case "se":
          return { ...row, urls: row.paths.map((path) => pageUrls.region(path)) };
        case "talk":
        case "fullscreen-text":
          return {
            ...row,
            voiceUrls: row.voicePaths.map((path) => pageUrls.region(path))
          };
        case "movie":
          return { ...row, fallbackUrl: pageUrls.region(row.fallbackPath) };
        default:
          return row;
      }
    });

    return {
      identity,
      readerStatus: "ok" as const,
      story: {
        chapterTitle: resolution.chapterTitle ?? "",
        episodeTitle: resolution.episodeTitle ?? "",
        scenarioId: resolution.scenarioId,
        bannerUrl: resolution.bannerPath ? pageUrls.region(resolution.bannerPath) : undefined
      },
      storySource: resolution.source,
      assetBase: getStoryAssetBase(),
      cast: document_.cast,
      rows,
      neighbors: page.value.neighbors
    };
  } catch {
    return {
      identity,
      readerStatus: "scenario-error" as const,
      storySource: resolution.source
    };
  }
};
