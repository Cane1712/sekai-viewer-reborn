// Further pages of the stamp list. Not Reborn's endpoint: Reborn's reads a missing `sort_order`
// as ascending, this list as descending.
import { normalizeRegion } from "#lib/i18n/region.js";
import { parsePositivePage } from "#lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchStampListPage } from "#lib/server/stamps.js";
import { parseClassicStampListQuery } from "#classic/stamp-classic.js";
import { jsonForEdge } from "#lib/server/page-cache.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const query = parseClassicStampListQuery(url.searchParams);

  try {
    const listPage = await fetchStampListPage(getMasterApiBaseUrl(), region, query, page);
    return jsonForEdge(toRebornEvent(event), listPage);
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
