// Further pages of the music list for the same filters and sort.
import { normalizeRegion } from "#content/lib/i18n/region.js";
import { parsePositivePage } from "#content/lib/server/catalogue-data.js";
import { getMasterApiBaseUrl } from "#content/lib/server/config.js";
import {
  logMusicListFilterDebug,
  MusicRegionDataNotReadyError
} from "#content/lib/server/music-list.js";
import { parseMusicListQueryState } from "#classic/music-list-query.js";
import { loadMusicListEntryPage } from "#classic/server/music-list-classic.js";
import { jsonForEdge, skipPageCache } from "#content/lib/server/page-cache.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const page = parsePositivePage(url.searchParams.get("page"));
  const query = parseMusicListQueryState(url.searchParams, region);

  try {
    const listPage = await loadMusicListEntryPage(getMasterApiBaseUrl(), region, query, page, () =>
      skipPageCache(event.locals)
    );
    return jsonForEdge(toRebornEvent(event), listPage);
  } catch (error) {
    logMusicListFilterDebug("data exception", { region, page, query, error });
    if (error instanceof MusicRegionDataNotReadyError) {
      return Response.json({ error: true, code: "REGION_DATA_NOT_READY" }, { status: 503 });
    }
    return Response.json({ error: true }, { status: 500 });
  }
};
