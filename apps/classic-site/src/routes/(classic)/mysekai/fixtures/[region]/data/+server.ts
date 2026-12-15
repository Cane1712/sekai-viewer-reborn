// Further pages of the fixture list for the same filters and order.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { jsonForEdge, skipPageCache } from "#content/lib/server/page-cache.js";
import { parseClassicFixtureListQuery } from "#classic/mysekai-fixture-query.js";
import { fetchMysekaiFixtureListPage } from "#classic/server/mysekai-fixture-index.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const query = parseClassicFixtureListQuery(url.searchParams);

  try {
    const listPage = await fetchMysekaiFixtureListPage(
      getMasterApiBaseUrl(),
      region,
      query,
      page,
      () => skipPageCache(event.locals)
    );
    // Reborn's cache tiers are keyed by Reborn's route id.
    return jsonForEdge(toRebornEvent(event), listPage);
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
