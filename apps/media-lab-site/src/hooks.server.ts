import type { Handle } from "@sveltejs/kit/hooks";
import {
  createUiLocaleHeadScript,
  createUiLocaleHeadScriptTransform
} from "@platform/i18n-runtime";
import { UI_LOCALE_COOKIE_NAMES } from "#lib/i18n/client-locale.js";
import { DEFAULT_UI_LOCALE } from "#lib/i18n/region.js";
import { getI18nBaseUrl, mediaLabI18nNamespaces, toRemoteNamespace } from "#lib/i18n/runtime.js";

/** The inline script that picks the visitor's UI language before first paint. */
const createI18nHeadScript = (): string =>
  createUiLocaleHeadScript({
    cookieNames: UI_LOCALE_COOKIE_NAMES,
    fallback: DEFAULT_UI_LOCALE,
    baseUrl: getI18nBaseUrl(),
    files: mediaLabI18nNamespaces.map(toRemoteNamespace)
  });

// The HTML is the same for every visitor, in the bundled English: the browser picks the UI
// language (see `createI18nHeadScript`). Server errors keep SvelteKit's default handling: this
// file defines no `handleError`.
export const handle: Handle = ({ event, resolve }) =>
  resolve(event, { transformPageChunk: createUiLocaleHeadScriptTransform(createI18nHeadScript) });
