import { error, json } from "@sveltejs/kit";
import { fetchExtraList } from "#lib/server/loaders/extra-library.js";
import { masterApi, pageRegion, withApi } from "#lib/server/api.js";
import { isExtraCategory, parseExtraQuery } from "#lib/views/extra/extra-query.js";
import type { RequestHandler } from "./$types";

/** Further pages of a MySekai, missions or news list ("Show more"): the page's list only. */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  if (!isExtraCategory(params.cat)) error(404, "Not found");
  const query = parseExtraQuery(params.cat, url.searchParams);
  const list = await withApi(() => fetchExtraList(masterApi(fetch), pageRegion(url), query));
  setHeaders({ "cache-control": "public, max-age=300" });
  return json(list.page);
};
