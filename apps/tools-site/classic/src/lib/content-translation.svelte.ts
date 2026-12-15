// The tools site's content translation state in the browser: the kit's loader, given this
// build's extra names source, the visitor's language from the root layout's data, and the mode cookie
// shared with the content site.
import { PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL, PUBLIC_SHARED_COOKIE_DOMAIN } from "$app/env/public";
import { page } from "$app/state";
import { CONTENT_TRANS_MODE_COOKIE_NAME } from "@platform/ui-classic/content-translation";
import { createContentTranslation } from "@platform/ui-classic/content-translation-state";
import {
  readCookie,
  readDocumentCookie,
  writeSharedSettingCookie
} from "@platform/ui-shell/shared-settings";

export const {
  readStoredContentTransMode,
  saveContentTransMode,
  currentContentTransMode,
  setContentTranslationFetcher,
  resetContentTranslationState,
  lookupPageContentTranslation,
  pageContentTransText,
  characterNameText
} = createContentTranslation({
  // Unit tests of other pages render `ContentTrans` in jsdom; they must not reach the network, so
  // tests load nothing unless they set a fetcher.
  fetcher: import.meta.env.MODE === "test" ? null : (input, init) => fetch(input, init),
  extraNamesBaseUrl: () => PUBLIC_CONTENT_NAMES_EXTRA_BASE_URL,
  uiLocale: () => {
    const locale = (page.data as { uiLocale?: unknown } | undefined)?.uiLocale;
    return typeof locale === "string" ? locale : null;
  },
  modeCookie: {
    read: () => readCookie(readDocumentCookie(), CONTENT_TRANS_MODE_COOKIE_NAME),
    write: (mode) =>
      writeSharedSettingCookie(CONTENT_TRANS_MODE_COOKIE_NAME, mode, PUBLIC_SHARED_COOKIE_DOMAIN)
  }
});
