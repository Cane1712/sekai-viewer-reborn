import { json } from "@sveltejs/kit";
import { fetchLibraryPage } from "#lib/server/loaders/library.js";
import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import { parseLibraryQuery } from "#lib/views/library/library-query.js";
import type { RequestHandler } from "./$types";

/** Further pages of a library query ("Show more" on the library, find and character pages). */
export const GET: RequestHandler = async ({ url, fetch, setHeaders }) => {
  const page = await withApi(() =>
    fetchLibraryPage(masterApi(fetch), pageRegion(url), parseLibraryQuery(url.searchParams))
  );
  setHeaders({ "cache-control": "public, max-age=300" });
  return json(page);
};
