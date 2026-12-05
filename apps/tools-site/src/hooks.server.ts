import type { Handle, HandleServerError } from "@sveltejs/kit/hooks";
import { createRootHtmlLocaleTransform, varyOnDetectedUiLocale } from "@platform/i18n-runtime";
import { getRequestUiLocale } from "#lib/i18n/region.js";

// Renders the root `<html lang dir>` from the UI locale (cookie, else the
// browser's Accept-Language) so SSR output matches the interface language
// before hydration.
export const handle: Handle = async ({ event, resolve }) => {
  const { locale, fromAcceptLanguage } = getRequestUiLocale(event);
  const response = await resolve(event, {
    transformPageChunk: createRootHtmlLocaleTransform(locale)
  });
  return varyOnDetectedUiLocale(response, {
    fromAcceptLanguage,
    isDataRequest: event.isDataRequest
  });
};

// Walks the `cause` chain like SvelteKit's default handler: Node's fetch keeps
// the network reason (ECONNREFUSED, ENOTFOUND) in `cause`, not in the message.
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

// Expected errors (`error(404, …)` and framework 404s) keep SvelteKit's default
// message and are not logged. An unexpected error is logged once with a
// correlation id, the route pattern, and the method only: never the request URL,
// query, headers, or cookies. The user receives the generic message and the id.
export const handleError: HandleServerError = ({ kind, error, event }) => {
  if (kind !== "unknown") return;

  const errorId = crypto.randomUUID();
  // The chain is a separate string argument so its stack lines print unescaped.
  console.error(
    "tools-site: unexpected server error",
    { errorId, status: 500, method: event.request.method, routeId: event.route.id },
    `\n${describeErrorChain(error)}`
  );

  return { message: "Internal Error", errorId };
};
