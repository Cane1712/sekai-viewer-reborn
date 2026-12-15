// Further pages of the gacha list for the same filters and sort.
import { normalizeRegion } from "#lib/i18n/region.js";
import { parsePositivePage } from "#lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parseGachaListQuery } from "#classic/gacha-list-query.js";
import { fetchGachaListPage } from "#classic/server/gacha-catalogue.js";
import { jsonForEdge } from "#lib/server/page-cache.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const query = parseGachaListQuery(url.searchParams);

  try {
    const listPage = await fetchGachaListPage(getMasterApiBaseUrl(), region, query, page);
    return jsonForEdge(toRebornEvent(event), listPage);
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
