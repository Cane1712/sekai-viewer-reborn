import { error, json } from "@sveltejs/kit";
import { MasterApiError, num, objs } from "@platform/sekai-domain";
import { masterApi, routeRegion } from "#lib/server/api.js";
import { parseIds } from "#lib/server/loaders/me.js";
import type { RequestHandler } from "./$types";

/**
 * The game characters of 3D models (`?ids=21,1180`, at most 100), as `{ "<3D ID>": <character> }`:
 * a virtual live's MC names its speakers by their 3D model only. Unknown IDs are left out.
 */
export const GET: RequestHandler = async ({ params, url, fetch, setHeaders }) => {
  const region = routeRegion(params.region);
  const ids = parseIds(url.searchParams.get("ids"), 100);
  const characters: Record<string, number> = {};
  if (ids.length > 0) {
    try {
      const body = await masterApi(fetch).get(`character3ds/${region}/batch`, {
        ids: ids.join(",")
      });
      for (const item of objs(body.items)) {
        const id = num(item.id);
        const characterId = num(item.gameCharacterId);
        if (id !== null && characterId !== null) characters[String(id)] = characterId;
      }
    } catch (caught) {
      if (caught instanceof MasterApiError) error(503, "Data is unavailable right now");
      throw caught;
    }
  }
  setHeaders({ "cache-control": "public, max-age=86400" });
  return json(characters);
};
