import { browser } from "$app/env";
import { loadUiText } from "@platform/i18n-runtime";
import { UI_LOCALE_DEPENDENCY } from "#lib/i18n/client-locale.js";
import {
  getLocalI18nMessages,
  mediaLabI18nNamespaces,
  loadI18nMessageBundle
} from "#lib/i18n/runtime.js";
import type { LayoutLoad } from "./$types";

/**
 * UI text for every page (`loadUiText`): the bundled English on the server and during
 * hydration; once the root layout has activated the visitor's locale and invalidated
 * `UI_LOCALE_DEPENDENCY`, that locale's dictionary.
 */
export const load: LayoutLoad = async ({ data, depends, fetch }) => {
  depends(UI_LOCALE_DEPENDENCY);
  const uiText = await loadUiText(
    browser,
    (locale) => loadI18nMessageBundle(locale, mediaLabI18nNamespaces, fetch),
    getLocalI18nMessages(mediaLabI18nNamespaces)
  );
  return { ...data, ...uiText };
};
