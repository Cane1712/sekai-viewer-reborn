import { browser } from "$app/env";
import { CLASSIC_UI_LOCALE_DEPENDENCY, loadClassicUiText } from "#classic/i18n/runtime.js";
import { base, stripBase } from "#classic/paths.js";
import type { LayoutLoad } from "./$types";

/**
 * UI text for every page: the bundled English on the server and during hydration; once the
 * root layout has activated the visitor's language and invalidated the dependency, that
 * language's dictionary.
 */
export const load: LayoutLoad = async ({ data, depends, fetch, url }) => {
  depends(CLASSIC_UI_LOCALE_DEPENDENCY);
  const uiText = await loadClassicUiText(browser, stripBase(url.pathname, base), fetch);
  return { ...data, ...uiText };
};
