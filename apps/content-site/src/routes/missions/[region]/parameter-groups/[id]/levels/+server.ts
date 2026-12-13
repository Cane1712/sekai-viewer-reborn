import { normalizeRegion } from "#lib/i18n/region.js";
import { parseRouteId } from "#lib/route-id.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parsePositivePage } from "#lib/server/catalogue-data.js";
import { fetchMissionParameterGroupLevels } from "#lib/server/mission-list.js";
import { jsonForEdge } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const parameterGroupId = parseRouteId(params.id);
  if (parameterGroupId === null) return Response.json({ error: true }, { status: 400 });

  try {
    const levels = await fetchMissionParameterGroupLevels(
      getMasterApiBaseUrl(),
      normalizeRegion(params.region),
      parameterGroupId,
      parsePositivePage(url.searchParams.get("page"))
    );
    return jsonForEdge(event, levels);
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
