// Further pages of the virtual live list for the same query.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import {
  fetchVirtualLiveCatalogue,
  queryVirtualLives
} from "#classic/server/virtual-live-catalogue.js";
import { parseVirtualLiveListQuery, VIRTUAL_LIVE_PAGE_SIZE } from "#classic/virtual-live-query.js";
import { jsonForEdge } from "#content/lib/server/page-cache.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  try {
    const query = parseVirtualLiveListQuery(url.searchParams);
    const all = await fetchVirtualLiveCatalogue(getMasterApiBaseUrl(), region, query.spoiler);
    return jsonForEdge(
      toRebornEvent(event),
      queryVirtualLives(all, query, page, VIRTUAL_LIVE_PAGE_SIZE)
    );
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
