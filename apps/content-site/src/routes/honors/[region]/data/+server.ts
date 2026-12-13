import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parsePositivePage } from "#lib/server/catalogue-data.js";
import { fetchHonorListPage, parseHonorListQueryState } from "#lib/server/honor-list.js";
import { jsonForEdge, skipPageCache } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url, locals } = event;
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const queryState = parseHonorListQueryState(url.searchParams);

  try {
    const honorPage = await fetchHonorListPage(getMasterApiBaseUrl(), region, page, queryState);
    // The type filter always lists the Bonds type; a failed type request leaves only it.
    if (honorPage.availableHonorTypes.length < 2) skipPageCache(locals);
    return jsonForEdge(event, honorPage);
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
