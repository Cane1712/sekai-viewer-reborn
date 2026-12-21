import { invalidate } from "$app/navigation";
import { PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import { activateUiLocale } from "@platform/i18n-runtime";
import {
  SHARED_UI_LOCALE_COOKIE_NAME,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";
import { trackLoad } from "#lib/loading.svelte.js";
import { DEFAULT_UI_LOCALE, normalizeUiLocale, type SupportedUiLocale } from "./config.js";
import { UI_LOCALE_DEPENDENCY } from "./client-locale.js";

/** The language the interface shows; the server and the hydrating render use English. */
export const uiLocaleState = $state<{ current: SupportedUiLocale }>({ current: DEFAULT_UI_LOCALE });

/** Re-runs the root load (`+layout.ts`) for `locale`; it fetches that locale's dictionary. */
export const showUiLocale = async (locale: SupportedUiLocale): Promise<void> => {
  activateUiLocale(locale);
  const changed = uiLocaleState.current !== locale;
  uiLocaleState.current = locale;
  if (changed || locale !== DEFAULT_UI_LOCALE) {
    // Keep `page.state`: it holds the open layers, which a reset would drop from the page while
    // their history entries stay, so Back would bring them up again.
    await trackLoad(() => invalidate(UI_LOCALE_DEPENDENCY, true));
  }
};

/** Saves the chosen language in the cookie shared with the other sites and shows it. */
export const switchUiLocale = async (value: string): Promise<void> => {
  const locale = normalizeUiLocale(value);
  if (locale === uiLocaleState.current) return;
  writeSharedSettingCookie(SHARED_UI_LOCALE_COOKIE_NAME, locale, PUBLIC_SHARED_COOKIE_DOMAIN);
  try {
    await showUiLocale(locale);
  } catch (error: unknown) {
    console.error("sekai-viewer-neo: failed to switch the interface language", error);
  }
};
