// Further pages of the event list for the same filters and sort.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { parseEventListQuery } from "#classic/event-list-query.js";
import { fetchEventListPage } from "#classic/server/event-catalogue.js";
import { jsonForEdge, skipPageCache } from "#content/lib/server/page-cache.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const query = parseEventListQuery(url.searchParams);

  try {
    const listPage = await fetchEventListPage(getMasterApiBaseUrl(), region, query, page, () =>
      skipPageCache(event.locals)
    );
    return jsonForEdge(toRebornEvent(event), listPage);
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
