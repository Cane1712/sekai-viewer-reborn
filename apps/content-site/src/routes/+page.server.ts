import { getServerI18nText } from "#lib/i18n/runtime.js";
import {
  DEFAULT_REGION,
  getRequestUiLocale,
  normalizeRegion,
  PREFERRED_REGION_COOKIE_NAME
} from "#lib/i18n/region.js";
import { getVersions } from "@platform/sekai-master-api-sdk";
import {
  loadHomeLatestData,
  loadHomeNews,
  loadHomeRegionEventCard,
  parseVersionsByRegion,
  type VersionsByRegion
} from "#lib/server/home-page-data.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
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

export const load: PageServerLoad = async ({ cookies, fetch, request }) => {
  const uiLocale = getRequestUiLocale({ cookies, request }).locale;
  const baseUrl = getMasterApiBaseUrl();
  const [
    [homeEventDataUnavailable, homeEventDataRequestFailed, homeEventNoneRunning],
    versionsByRegion
  ] = await Promise.all([
    Promise.all([
      getServerI18nText(uiLocale, "homeEventDataUnavailable", fetch),
      getServerI18nText(uiLocale, "homeEventDataRequestFailed", fetch),
      getServerI18nText(uiLocale, "homeEventNoneRunning", fetch)
    ]),
    loadVersionsByRegion(baseUrl)
  ]);
  const initialRegion = normalizeRegion(cookies.get(PREFERRED_REGION_COOKIE_NAME), DEFAULT_REGION);
  const initialCard = loadHomeRegionEventCard({
    baseUrl,
    region: initialRegion,
    unavailableErrorText: homeEventDataUnavailable,
    requestFailedErrorText: homeEventDataRequestFailed,
    noEventText: homeEventNoneRunning
  });
  const initialLatestData = loadHomeLatestData(baseUrl, initialRegion);
  const initialNews = loadHomeNews(initialRegion);

  return {
    initialRegion,
    initialCard,
    initialLatestData,
    initialNews,
    versionsByRegion,
    currentEventLoadFailedMessage: homeEventDataRequestFailed
  };
};
