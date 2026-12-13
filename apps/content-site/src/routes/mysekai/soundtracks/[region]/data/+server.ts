import { parseMysekaiSoundtrackListQuery } from "#lib/domain/mysekai.js";
import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { parsePositivePage } from "#lib/server/catalogue-data.js";
import { fetchMysekaiSoundtrackListPage } from "#lib/server/mysekai.js";
import { jsonForEdge } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const query = parseMysekaiSoundtrackListQuery(url.searchParams);

  try {
    return jsonForEdge(
      event,
      await fetchMysekaiSoundtrackListPage(getMasterApiBaseUrl(), region, query, page)
    );
  } catch {
    return Response.json({ error: true }, { status: 500 });
  }
};
