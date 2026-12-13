import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchMissionCharacterOptions } from "#lib/server/mission-characters.js";
import { jsonForEdge, skipPageCache } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

// The Character Missions picker fetches this once per region, so choosing another
// character reloads only that character's missions.
export const GET: RequestHandler = async (event) => {
  const { params, locals } = event;
  try {
    return jsonForEdge(event, {
      items: await fetchMissionCharacterOptions(
        getMasterApiBaseUrl(),
        normalizeRegion(params.region),
        () => skipPageCache(locals)
      )
    });
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
