import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parsePositivePage } from "#lib/server/catalogue-data.js";
import {
  fetchMissionListPage,
  parseMissionCharacterId,
  parseMissionFamily
} from "#lib/server/mission-list.js";
import { jsonForEdge } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const family = parseMissionFamily(url.searchParams);

  try {
    return jsonForEdge(
      event,
      await fetchMissionListPage(
        getMasterApiBaseUrl(),
        region,
        family ? [family] : undefined,
        page,
        {
          characterId:
            family === "characterMissionV2s" ? parseMissionCharacterId(url.searchParams) : null
        }
      )
    );
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
