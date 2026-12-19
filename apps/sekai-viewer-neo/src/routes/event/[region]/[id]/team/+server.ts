import { json } from "@sveltejs/kit";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import { loadTeamMembers } from "#lib/server/loaders/event-pick.js";
import type { RequestHandler } from "./$types";

/** Power and skill of up to five cards: the song pick's team (the owned cards are local). */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const ids = (url.searchParams.get("ids") ?? "")
    .split(",")
    .map(Number)
    .filter((id) => Number.isSafeInteger(id) && id > 0)
    .slice(0, 5);
  const members = await withApi(() =>
    loadTeamMembers(masterApi(fetch), routeRegion(params.region), ids)
  );
  setHeaders({ "cache-control": "public, max-age=600" });
  return json(members);
};
