import { SEKAI_MASTER_API_BASE_URL } from "$app/env/private";
import { getRequestEvent } from "$app/server";
import { error } from "@sveltejs/kit";
import {
  createMasterApi,
  isNotFound,
  isRegion,
  MasterApiError,
  type MasterApi,
  type Region
} from "@platform/sekai-domain";
import { dev } from "$app/env";
import {
  readRegionQuery,
  readSpoilerQuery,
  readsRegionQuery,
  readsSpoilerQuery
} from "#lib/view-query.js";
import { skipEdgeCache } from "./page-cache.js";

/** The master API through a load's own `fetch`. */
export const masterApi = (fetch: typeof globalThis.fetch): MasterApi =>
  createMasterApi({ baseUrl: SEKAI_MASTER_API_BASE_URL ?? "", fetch });

/**
 * A list request's `spoiler`: true when the URL asks for unreleased content (`?spoiler=1`, which
 * the browser adds while Settings › Spoilers is on, `#lib/view-query`); otherwise left out, and
 * the API leaves unreleased items out. Only the routes in `spoilerQueryRoutes` may read it, so
 * the browser knows which URLs to give the parameter; in development any other route fails.
 */
export const listSpoiler = (): true | undefined => {
  const { url } = getRequestEvent();
  if (dev && !readsSpoilerQuery(url.pathname)) {
    throw new Error(`${url.pathname} reads ?spoiler= but is not in spoilerQueryRoutes`);
  }
  return readSpoilerQuery(url.searchParams) || undefined;
};

/** The region named by the route, or a 404. */
export const routeRegion = (value: string): Region => {
  if (!isRegion(value)) error(404, "Not found");
  return value;
};

/** A positive integer route ID, or a 404. */
export const routeId = (value: string): number => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) error(404, "Not found");
  return id;
};

/**
 * The region of a page or endpoint without one in its path: `?region=`, else JP. The browser adds
 * the visitor's server (`#lib/view-query`); the server never reads the cookie, so the answer is
 * the same for everyone. In development a route missing from `regionQueryRoutes` fails.
 */
export const pageRegion = (url: URL): Region => {
  if (dev && !readsRegionQuery(url.pathname)) {
    throw new Error(`${url.pathname} reads ?region= but is not in regionQueryRoutes`);
  }
  return readRegionQuery(url.searchParams);
};

/** Rethrows an API failure as the page's error: 404 for a missing entity, 503 otherwise. */
export const apiFailure = (caught: unknown): never => {
  if (isNotFound(caught)) error(404, "Not found");
  if (caught instanceof MasterApiError) error(503, "Data is unavailable right now");
  throw caught;
};

/** Runs `load`, turning API failures into page errors. */
export const withApi = async <T>(load: () => Promise<T>): Promise<T> => {
  try {
    return await load();
  } catch (caught) {
    return apiFailure(caught);
  }
};

/**
 * A result that may fail on its own without failing the page: null on an API error, and the
 * answer is not kept at the edge (`skipEdgeCache`).
 */
export const optional = async <T>(load: () => Promise<T>): Promise<T | null> => {
  try {
    return await load();
  } catch (caught) {
    if (caught instanceof MasterApiError) {
      skipEdgeCache();
      return null;
    }
    throw caught;
  }
};
