// The filter panel's option lists, fetched when the panel opens: composers, arrangers and
// lyricists of every song, and the outside characters.
import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import {
  buildMusicListFilterMeta,
  fetchMusicCatalog,
  getDefaultMusicListFilterMeta,
  logMusicListFilterDebug
} from "#lib/server/music-list.js";
import { parseMusicListQueryState } from "#classic/music-list-query.js";
import { fetchOutsideCharacters } from "#classic/server/music-list-vocals.js";
import { failedLoadFallback, jsonForEdge } from "#lib/server/page-cache.js";
import { toRebornEvent } from "@platform/ui-classic/server/reborn-load";
import type { RequestHandler } from "./$types";

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const query = parseMusicListQueryState(url.searchParams, region);
  const outsideCharacters = fetchOutsideCharacters(region).catch(() =>
    failedLoadFallback(event.locals, [])
  );

  try {
    const catalog = await fetchMusicCatalog(
      getMasterApiBaseUrl(),
      region,
      query.spoiler,
      false,
      [],
      [],
      "",
      query.regionLimited
    );
    return jsonForEdge(toRebornEvent(event), {
      filterMeta: buildMusicListFilterMeta(catalog),
      outsideCharacters: await outsideCharacters,
      loadFailed: false as const
    });
  } catch (error) {
    logMusicListFilterDebug("metadata exception", { region, query, error });
    return Response.json(
      {
        filterMeta: getDefaultMusicListFilterMeta(),
        outsideCharacters: await outsideCharacters,
        loadFailed: true as const
      },
      { status: 500 }
    );
  }
};
