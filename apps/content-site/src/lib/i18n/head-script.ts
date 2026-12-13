import {
  createUiLocaleHeadScript,
  createUiLocaleHeadScriptTransform
} from "@platform/i18n-runtime";
import { UI_LOCALE_COOKIE_NAMES } from "./client-locale";
import { DEFAULT_UI_LOCALE } from "./region";
import { getRouteI18nNamespaces } from "./route-namespaces";
import { getI18nBaseUrl, toRemoteNamespace } from "./runtime";

/**
 * The inline script that picks the visitor's UI language before first paint, with the
 * dictionary files of `pathname` to preload. It depends on the path and the deployment only,
 * never on the visitor.
 */
export const createI18nHeadScript = (pathname: string): string =>
  createUiLocaleHeadScript({
    cookieNames: UI_LOCALE_COOKIE_NAMES,
    fallback: DEFAULT_UI_LOCALE,
    baseUrl: getI18nBaseUrl(),
    files: getRouteI18nNamespaces(pathname).map(toRemoteNamespace)
  });

/** A `transformPageChunk` that writes the head script for `pathname` into `app.html`. */
export const createI18nHeadScriptTransform = (
  pathname: string
): ((input: { html: string }) => string) =>
  createUiLocaleHeadScriptTransform(() => createI18nHeadScript(pathname));
