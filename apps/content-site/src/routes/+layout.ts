import { browser } from "$app/env";
import { loadUiText } from "@platform/i18n-runtime";
import { UI_LOCALE_DEPENDENCY } from "#lib/i18n/client-locale.js";
import { getRouteI18nNamespaces } from "#lib/i18n/route-namespaces.js";
import { getLocalI18nMessages, loadI18nMessageBundle } from "#lib/i18n/runtime.js";
import type { LayoutLoad } from "./$types";

/**
 * UI text for every page (`loadUiText`): the bundled English on the server and during
 * hydration; once the root layout has activated the visitor's locale and invalidated
 * `UI_LOCALE_DEPENDENCY`, that locale's dictionary.
 */
export const load: LayoutLoad = async ({ data, depends, fetch, url }) => {
  depends(UI_LOCALE_DEPENDENCY);
  const namespaces = getRouteI18nNamespaces(url.pathname);
  const uiText = await loadUiText(
    browser,
    (locale) => loadI18nMessageBundle(locale, namespaces, fetch),
    getLocalI18nMessages(namespaces)
  );
  return { ...data, ...uiText };
};
