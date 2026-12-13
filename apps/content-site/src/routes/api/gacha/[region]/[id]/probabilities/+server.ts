import { error, type RequestHandler } from "@sveltejs/kit";
import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { loadGachaProbabilityPayload } from "#lib/server/gacha-probability.js";
import { jsonForEdge, skipPageCache } from "#lib/server/page-cache.js";

export const GET: RequestHandler = async (event) => {
  const { params, locals } = event;
  const region = normalizeRegion(params.region);
  const gachaId = params.id?.trim() ?? "";
  if (!gachaId) {
    throw error(400, "Invalid gacha probability request.");
  }

  try {
    const payload = await loadGachaProbabilityPayload({
      baseUrl: getMasterApiBaseUrl(),
      region,
      gachaId,
      // Card details that failed to load leave probabilities missing or incomplete.
      onIncomplete: () => skipPageCache(locals)
    });
    if (!payload) {
      throw error(404, "Gacha probabilities not found.");
    }

    return jsonForEdge(event, payload, {
      offHeaders: { "cache-control": "private, max-age=300" }
    });
  } catch (routeError) {
    if (routeError && typeof routeError === "object" && "status" in routeError) {
      throw routeError;
    }
    throw error(502, "Failed to load gacha probabilities.");
  }
};
