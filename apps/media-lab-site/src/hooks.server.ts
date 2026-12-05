import type { Handle } from "@sveltejs/kit/hooks";
import { createRootHtmlLocaleTransform, varyOnDetectedUiLocale } from "@platform/i18n-runtime";
import { getRequestUiLocale } from "#lib/i18n/region.js";

// Renders the root `<html lang dir>` from the UI locale (cookie, else the
// browser's Accept-Language) so SSR output matches the interface language
// before hydration. Server errors keep
// SvelteKit's default handling: this file defines no `handleError`.
export const handle: Handle = async ({ event, resolve }) => {
  const { locale, fromAcceptLanguage } = getRequestUiLocale(event);
  const response = await resolve(event, {
    transformPageChunk: createRootHtmlLocaleTransform(locale)
  });
  return varyOnDetectedUiLocale(response, {
    fromAcceptLanguage,
    isDataRequest: event.isDataRequest
  });
};
