import { browser } from "$app/env";
import { CLASSIC_UI_LOCALE_DEPENDENCY, loadClassicUiText } from "#classic/i18n/runtime.js";
import type { LayoutLoad } from "./$types";

/**
 * The bundled English on the server and during hydration; once the root layout has activated
 * the visitor's language and invalidated the dependency, that language's dictionary.
 */
export const load: LayoutLoad = async ({ data, depends, fetch }) => {
  depends(CLASSIC_UI_LOCALE_DEPENDENCY);
  const uiText = await loadClassicUiText(browser, fetch);
  return { ...data, ...uiText };
};
