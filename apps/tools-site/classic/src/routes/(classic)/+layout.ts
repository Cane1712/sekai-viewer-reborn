import { browser } from "$app/env";
import { CLASSIC_UI_LOCALE_DEPENDENCY, loadClassicUiText } from "#classic/i18n/runtime.js";
import { base, stripBase } from "#classic/paths.js";
import type { LayoutLoad } from "./$types";

/**
 * Bundled English on the server and during hydration; the visitor's language once the root
 * layout has activated it and invalidated the dependency.
 */
export const load: LayoutLoad = async ({ data, depends, fetch, url }) => {
  depends(CLASSIC_UI_LOCALE_DEPENDENCY);
  const uiText = await loadClassicUiText(browser, stripBase(url.pathname, base), fetch);
  return { ...data, ...uiText };
};
