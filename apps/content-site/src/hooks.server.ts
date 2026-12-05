import type { Handle } from "@sveltejs/kit/hooks";
import { createRootHtmlLocaleTransform, varyOnDetectedUiLocale } from "@platform/i18n-runtime";
import { getRequestUiLocale, PREFERRED_REGION_COOKIE_NAME } from "#lib/i18n/region.js";
import { getRegionListRedirect } from "#lib/server/region-list-redirect.js";

export const handle: Handle = async ({ event, resolve }) => {
  const regionListRedirect = getRegionListRedirect(
    event.request.method,
    event.url,
    event.cookies.get(PREFERRED_REGION_COOKIE_NAME)
  );
  if (regionListRedirect) return regionListRedirect;

  const { locale, fromAcceptLanguage } = getRequestUiLocale(event);

  const response = await resolve(event, {
    transformPageChunk: createRootHtmlLocaleTransform(locale)
  });
  return varyOnDetectedUiLocale(response, {
    fromAcceptLanguage,
    isDataRequest: event.isDataRequest
  });
};
