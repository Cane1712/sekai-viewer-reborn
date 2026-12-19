import { error, json } from "@sveltejs/kit";
import { isNotFound, MasterApiError, time } from "@platform/sekai-domain";
import { masterApi, routeId, routeRegion } from "#lib/server/api.js";
import type { RequestHandler } from "./$types";

// When a card, an event or a song is out on a server: settings › Spoilers › Hide Japan-first
// content asks it for a JP page while another server is chosen. `{ at: null }` when the server
// does not have it at all.

const paths = { card: "cards", event: "events", music: "musics" } as const;
const timeField = { card: "releaseAt", event: "startAt", music: "publishedAt" } as const;

const isKind = (value: string): value is keyof typeof paths => Object.hasOwn(paths, value);

export const GET: RequestHandler = async ({ params, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const id = routeId(params.id);
  if (!isKind(params.kind)) error(404, "Not found");
  let at: number | null = null;
  try {
    const body = await masterApi(fetch).get(`${paths[params.kind]}/${region}/${id}`);
    at = time(body[timeField[params.kind]]) ?? 0;
  } catch (caught) {
    if (caught instanceof MasterApiError && !isNotFound(caught)) {
      error(503, "Data is unavailable right now");
    }
    if (!isNotFound(caught)) throw caught;
  }
  setHeaders({ "cache-control": "public, max-age=600" });
  return json({ at });
};
