import { browser } from "$app/env";
import { loadUiText } from "@platform/i18n-runtime";
import { UI_LOCALE_DEPENDENCY } from "#lib/i18n/client-locale.js";
import {
  getLocalI18nMessages,
  layoutI18nNamespaces,
  loadI18nMessageBundle
} from "#lib/i18n/runtime.js";
import type { LayoutLoad } from "./$types";

/**
 * UI text for every page: the bundled English on the server and during hydration; once the
 * root layout has activated the visitor's locale and invalidated `UI_LOCALE_DEPENDENCY`, that
 * locale's dictionary.
 */
export const load: LayoutLoad = async ({ depends, fetch }) => {
  depends(UI_LOCALE_DEPENDENCY);
  return loadUiText(
    browser,
    (locale) => loadI18nMessageBundle(locale, layoutI18nNamespaces, fetch),
    getLocalI18nMessages(layoutI18nNamespaces)
  );
};
