import { json } from "@sveltejs/kit";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import { fetchCardGachaPage } from "#lib/server/loaders/cards.js";
import type { RequestHandler } from "./$types";

/** Further pages of a card's "Also in" gachas; `skip` names its pick-up gachas. */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const page = Number(url.searchParams.get("page"));
  if (!Number.isSafeInteger(page) || page < 1) return json(null, { status: 400 });
  const skip = (url.searchParams.get("skip") ?? "")
    .split(",")
    .map(Number)
    .filter((id) => Number.isSafeInteger(id) && id > 0);
  const gachas = await withApi(() =>
    fetchCardGachaPage(masterApi(fetch), routeRegion(params.region), routeId(params.id), page, skip)
  );
  setHeaders({ "cache-control": "public, max-age=300" });
  return json(gachas);
};
