import { getVersions } from "@platform/sekai-master-api-sdk";
import {
  loadHomeLatestData,
  loadHomeNews,
  loadHomeRegionEventCard,
  isHomeLatestDataIncomplete,
  STAGE_EXTRA_TIMEOUT_MS,
  parseVersionsByRegion,
  type VersionsByRegion
} from "#lib/server/home-page-data.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { getFirstScreenBudgetMs, holdForPageCache, skipPageCache } from "#lib/server/page-cache.js";
import { readRegionQuery } from "#lib/region-query.js";
import { readSpoilerQuery } from "#lib/spoiler-query.js";
import type { PageServerLoad } from "./$types";

const loadVersionsByRegion = async (baseUrl: string): Promise<VersionsByRegion> => {
  try {
    const response = await getVersions({ baseUrl });
    if (response.error) {
      return {};
    }

    return parseVersionsByRegion(response.data);
  } catch {
    return {};
  }
};

// The region comes from the URL only (`?region=`, see `#lib/region-query.js`), never from the
// visitor's cookies, so every visitor gets the same page for a URL.
export const load: PageServerLoad = async ({ locals, url }) => {
  const baseUrl = getMasterApiBaseUrl();
  const versionsByRegion = await loadVersionsByRegion(baseUrl);
  const initialRegion = readRegionQuery(url.searchParams);
  const initialCard = loadHomeRegionEventCard({
    baseUrl,
    region: initialRegion,
    onIncomplete: () => skipPageCache(locals),
    stageExtraBudgetMs: getFirstScreenBudgetMs(locals, STAGE_EXTRA_TIMEOUT_MS)
  });
  const initialLatestData = loadHomeLatestData(
    baseUrl,
    initialRegion,
    readSpoilerQuery(url.searchParams)
  );
  const initialNews = loadHomeNews(initialRegion);
  await holdForPageCache(
    locals,
    [initialCard, initialLatestData, initialNews],
    ([card, latestData, news]) =>
      card.error !== null ||
      news.status === "error" ||
      news.status === "unavailable" ||
      isHomeLatestDataIncomplete(latestData) ||
      Object.keys(versionsByRegion).length === 0
  );

  return {
    initialRegion,
    initialCard,
    initialLatestData,
    initialNews,
    versionsByRegion
  };
};
