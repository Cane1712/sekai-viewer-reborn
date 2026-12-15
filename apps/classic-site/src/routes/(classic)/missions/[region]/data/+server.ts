// Further pages of a mission list. Title missions come from the raw master tables and are paged
// here; every other family is Reborn's endpoint as it is.
import { parseClassicMissionFamily, parseMissionListQuery } from "#classic/mission-query.js";
import { fetchHonorMissionPage } from "#classic/server/mission-classic.js";
import { rebornHandler, toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import { GET as rebornGET } from "#content/routes/missions/[region]/data/+server.js";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { jsonForEdge } from "#content/lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  if (parseClassicMissionFamily(url.searchParams) !== "honorMissions") {
    return rebornHandler(rebornGET)(event);
  }
  const result = await fetchHonorMissionPage(
    getMasterApiBaseUrl(),
    normalizeRegion(params.region),
    parseMissionListQuery(url.searchParams, "honorMissions"),
    parsePositivePage(url.searchParams.get("page"))
  ).catch(() => null);
  return result
    ? jsonForEdge(toRebornEvent(event), result)
    : Response.json({ error: true }, { status: 500 });
};
