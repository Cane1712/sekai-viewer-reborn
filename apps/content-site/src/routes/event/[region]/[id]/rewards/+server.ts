import { getEventsByRegionByIdRewards } from "@platform/sekai-master-api-sdk";
import { error, type RequestHandler } from "@sveltejs/kit";
import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { jsonForEdge } from "#lib/server/page-cache.js";

export const GET: RequestHandler = async (event) => {
  const { params } = event;
  const id = params.id?.trim() ?? "";
  const region = params.region?.trim() ?? "";
  if (!id || !region) throw error(400, "Invalid event rewards request.");
  try {
    const response = await getEventsByRegionByIdRewards({
      baseUrl: getMasterApiBaseUrl(),
      path: { region: normalizeRegion(region), id }
    });
    if (response.error) throw error(404, "Event rewards not found.");
    return jsonForEdge(event, response.data, {
      offHeaders: { "cache-control": "private, max-age=300" }
    });
  } catch (routeError) {
    if (routeError && typeof routeError === "object" && "status" in routeError) throw routeError;
    throw error(502, "Failed to load event rewards.");
  }
};
