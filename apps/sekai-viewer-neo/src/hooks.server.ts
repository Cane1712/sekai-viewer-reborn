import type { Handle, HandleServerError } from "@sveltejs/kit/hooks";
import {
  createUiLocaleHeadScript,
  createUiLocaleHeadScriptTransform
} from "@platform/i18n-runtime";
import { UI_LOCALE_COOKIE_NAMES } from "#lib/i18n/client-locale.js";
import { DEFAULT_UI_LOCALE } from "#lib/i18n/config.js";
import { getI18nBaseUrl, layoutI18nNamespaces, toRemoteNamespace } from "#lib/i18n/runtime.js";
import { applyEdgeCache } from "#lib/server/page-cache.js";
import { applyRobotsNoindex } from "#lib/server/robots.js";

/** The inline script that picks the visitor's UI language before first paint. */
const createI18nHeadScript = (): string =>
  createUiLocaleHeadScript({
    cookieNames: UI_LOCALE_COOKIE_NAMES,
    fallback: DEFAULT_UI_LOCALE,
    baseUrl: getI18nBaseUrl(),
    files: layoutI18nNamespaces.map(toRemoteNamespace)
  });

// The HTML is the same for every visitor, in the bundled English: the browser picks the UI
// language (see `createI18nHeadScript`), so the edge may keep it (`applyEdgeCache`).
export const handle: Handle = async ({ event, resolve }) => {
  const startedAt = Date.now();
  const response = await resolve(event, {
    transformPageChunk: createUiLocaleHeadScriptTransform(createI18nHeadScript)
  });
  return applyRobotsNoindex(await applyEdgeCache(event, response, startedAt));
};

// Walks the `cause` chain like SvelteKit's default handler.
const describeErrorChain = (error: unknown): string => {
  const links: string[] = [];
  const seen = new Set<unknown>();
  let current = error;
  while (current instanceof Error && !seen.has(current)) {
    seen.add(current);
    links.push(current.stack ?? `${current.name}: ${current.message}`);
    current = current.cause;
  }
  if (current !== undefined && !seen.has(current)) links.push(String(current));
  return links.join("\nCaused by: ");
};

// Expected errors keep SvelteKit's default message and are not logged. An unexpected error is
// logged once with a correlation id, the route pattern and the method only: never the URL,
// query, headers or cookies. The visitor receives the generic message and the id.
export const handleError: HandleServerError = ({ kind, error, event }) => {
  // An answer that met an error (a streamed promise that rejected, too) is not for the edge.
  event.locals.edgeCache = "skip";
  if (kind !== "unknown") return;
  const errorId = crypto.randomUUID();
  console.error(
    "sekai-viewer-neo: unexpected server error",
    { errorId, status: 500, method: event.request.method, routeId: event.route.id },
    `\n${describeErrorChain(error)}`
  );
  return { message: "Internal Error", errorId };
};
