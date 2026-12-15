// Further pages of Titles > Others, or of Titles > Kizuna with `honor_type=bonds`, for the same
// filters and sort.
import {
  isBondsHonorList,
  parseBondsHonorListQuery,
  parseHonorListQuery
} from "#classic/honor-query.js";
import {
  fetchBondsHonorIndex,
  fetchHonorIndex,
  queryBondsHonors,
  queryHonors
} from "#classic/server/honor-index.js";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { jsonForEdge, skipPageCache } from "#content/lib/server/page-cache.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const baseUrl = getMasterApiBaseUrl();
  // Reborn's answer carries the lists of both families, and `jsonForEdge` keeps a page past the
  // end out of the edge cache only when both are empty; this answer carries one.
  const answer = (body: { items: readonly unknown[] }): Response => {
    if (page !== 1 && body.items.length === 0) skipPageCache(event.locals);
    return jsonForEdge(toRebornEvent(event), body);
  };

  try {
    if (isBondsHonorList(url.searchParams)) {
      const index = await fetchBondsHonorIndex(baseUrl, region);
      return answer(queryBondsHonors(index, parseBondsHonorListQuery(url.searchParams), page));
    }
    const index = await fetchHonorIndex(baseUrl, region);
    return answer(queryHonors(index, parseHonorListQuery(url.searchParams), page));
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
