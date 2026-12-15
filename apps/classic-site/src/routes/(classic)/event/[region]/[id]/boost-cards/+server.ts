// Loaded once the event page is in the browser: the whole card list of the region is needed,
// too much to wait for in the page load.
import { error } from "@sveltejs/kit";
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parseRouteId } from "#content/lib/route-id.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import { readSpoilerQuery } from "#content/lib/spoiler-query.js";
import { fetchEventBoostCards } from "#classic/server/event-detail-extras.js";
import type { RequestHandler } from "./$types";

const NO_STORE = { "cache-control": "private, no-store" };

export const GET: RequestHandler = async ({ params, url }) => {
  const id = parseRouteId(params.id);
  if (id === null) error(404, "Not found");
  try {
    const result = await fetchEventBoostCards(
      getMasterApiBaseUrl(),
      normalizeRegion(params.region),
      Number(id),
      readSpoilerQuery(url.searchParams)
    );
    if (result.status === "missing") {
      return Response.json({ error: "not_found" }, { status: 404, headers: NO_STORE });
    }
    if (result.status === "unavailable") {
      return Response.json({ error: true }, { status: 503, headers: NO_STORE });
    }
    return Response.json(result.cards, { headers: { "cache-control": "public, max-age=300" } });
  } catch {
    return Response.json({ error: true }, { status: 502, headers: NO_STORE });
  }
};
