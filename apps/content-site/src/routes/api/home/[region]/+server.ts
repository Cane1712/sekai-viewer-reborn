import { varyOnDetectedUiLocale } from "@platform/i18n-runtime";
import { getServerI18nText } from "#lib/i18n/runtime.js";
import { getRequestUiLocale, normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { loadHomeRegionData } from "#lib/server/home-page-data.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async ({ cookies, fetch, params, request }) => {
  const region = normalizeRegion(params.region);
  const { locale: uiLocale, fromAcceptLanguage } = getRequestUiLocale({ cookies, request });
  const [homeEventDataUnavailable, homeEventDataRequestFailed, homeEventNoneRunning] =
    await Promise.all([
      getServerI18nText(uiLocale, "homeEventDataUnavailable", fetch),
      getServerI18nText(uiLocale, "homeEventDataRequestFailed", fetch),
      getServerI18nText(uiLocale, "homeEventNoneRunning", fetch)
    ]);

  const regionData = await loadHomeRegionData({
    baseUrl: getMasterApiBaseUrl(),
    region,
    unavailableErrorText: homeEventDataUnavailable,
    requestFailedErrorText: homeEventDataRequestFailed,
    noEventText: homeEventNoneRunning
  });

  // The error texts are localized, so a detected locale must key any cache.
  return varyOnDetectedUiLocale(Response.json(regionData), { fromAcceptLanguage, localized: true });
};
