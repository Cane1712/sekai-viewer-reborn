// This site's content translation state in the browser: the kit's loader, given this build's
// extra names source, the visitor's language once the root layout has activated it, and the mode
// cookie (Reborn's content and tools sites share it).
import { PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL, PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import { CONTENT_TRANS_MODE_COOKIE_NAME } from "@platform/ui-classic/content-translation";
import { createContentTranslation } from "@platform/ui-classic/content-translation-state";
import {
  readCookie,
  readDocumentCookie,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";

// Pages render the original text on the server and while they hydrate. Nothing loads before the
// root layout names the visitor's language: a lookup until then would fetch English files.
const visitor = $state<{ locale: string | null }>({ locale: null });
// Unit tests of other pages render `ContentTrans` in jsdom; they must not reach the network, so
// tests load nothing unless they set a fetcher.
let sourceFetcher: typeof fetch | null =
  import.meta.env.MODE === "test" ? null : (input, init) => fetch(input, init);

const translation = createContentTranslation({
  fetcher: null,
  extraNamesBaseUrl: () => PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL,
  uiLocale: () => visitor.locale,
  modeCookie: {
    read: () => readCookie(readDocumentCookie(), CONTENT_TRANS_MODE_COOKIE_NAME),
    write: (mode) =>
      writeSharedSettingCookie(CONTENT_TRANS_MODE_COOKIE_NAME, mode, PUBLIC_SHARED_COOKIE_DOMAIN)
  }
});

export const {
  readStoredContentTransMode,
  saveContentTransMode,
  currentContentTransMode,
  lookupPageContentTranslation,
  pageContentTransText,
  characterNameText
} = translation;

/** Root layout: translations load in `locale`, the language the page now shows. */
export const setContentTranslationLocale = (locale: string): void => {
  translation.setContentTranslationFetcher(sourceFetcher);
  visitor.locale = locale;
};

/** Replaces the fetch the sources load with; `null` loads nothing (tests). */
export const setContentTranslationFetcher = (fetcher: typeof fetch | null): void => {
  sourceFetcher = fetcher;
  if (visitor.locale !== null) translation.setContentTranslationFetcher(fetcher);
};

/** Clears the loaded sources, the mode and the language (tests). */
export const resetContentTranslationState = (): void => {
  translation.resetContentTranslationState();
  translation.setContentTranslationFetcher(null);
  visitor.locale = null;
};
