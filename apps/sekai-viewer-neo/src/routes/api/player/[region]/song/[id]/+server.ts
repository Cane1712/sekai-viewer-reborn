import { json } from "@sveltejs/kit";
import { masterApi, routeId, routeRegion, withApi } from "#lib/server/api.js";
import { loadSongTrack } from "#lib/server/loaders/player.js";
import type { RequestHandler } from "./$types";

/** A song's versions, for the player to queue a song it knew only by its list row. */
export const GET: RequestHandler = async ({ params, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const id = routeId(params.id);
  const song = await withApi(() => loadSongTrack(masterApi(fetch), region, id));
  setHeaders({ "cache-control": "public, max-age=600" });
  return json(song);
};
