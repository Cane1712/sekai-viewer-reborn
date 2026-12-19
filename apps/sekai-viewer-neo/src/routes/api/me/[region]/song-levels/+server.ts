import { json } from "@sveltejs/kit";
import { masterApi, routeRegion, withApi } from "#lib/server/api.js";
import { fetchAllSongs } from "#lib/server/loaders/library.js";
import type { ClearSong } from "#lib/views/me/clears.js";
import type { RequestHandler } from "./$types";

/** Every released song with its difficulties' levels, for Me › Clears (the marks are local). */
export const GET: RequestHandler = async ({ params, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const songs = await withApi(() => fetchAllSongs(masterApi(fetch), region));
  const now = Date.now();
  setHeaders({ "cache-control": "public, max-age=600" });
  return json(
    songs
      .filter((song) => song.publishedAt === null || song.publishedAt <= now)
      .map((song): ClearSong => ({
        id: song.id,
        title: song.title,
        unit: song.unit,
        levels: song.levels
      }))
  );
};
