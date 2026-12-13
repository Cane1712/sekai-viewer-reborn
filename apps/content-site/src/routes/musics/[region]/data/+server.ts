import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import {
  canUsePaginatedMusicList,
  createMusicListPage,
  fetchMusicCatalog,
  fetchMusicListPage,
  hasMusicListFilters,
  logMusicListFilterDebug,
  MusicRegionDataNotReadyError,
  parseMusicListQueryState
} from "#lib/server/music-list.js";
import { jsonForEdge } from "#lib/server/page-cache.js";
import type { RequestHandler } from "./$types";

const parsePageNumber = (value: string | null): number => {
  const parsed = Number.parseInt(value ?? "", 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
};

export const GET: RequestHandler = async (event) => {
  const { params, url } = event;
  const region = normalizeRegion(params.region);
  const page = parsePageNumber(url.searchParams.get("page"));
  const queryState = parseMusicListQueryState(url.searchParams, region);
  const hasFilters = hasMusicListFilters(queryState);

  logMusicListFilterDebug("data request", {
    region,
    page,
    queryState,
    hasFilters,
    includeSpoilerContent: queryState.spoiler
  });

  try {
    const startedAt = performance.now();
    const baseUrl = getMasterApiBaseUrl();
    const usePaginatedList = canUsePaginatedMusicList(queryState);
    let musicListPage: ReturnType<typeof createMusicListPage>;
    let catalogItemCount: number | null = null;

    if (usePaginatedList) {
      musicListPage = await fetchMusicListPage(baseUrl, region, queryState, page);
    } else {
      const catalog = await fetchMusicCatalog(
        baseUrl,
        region,
        queryState.spoiler,
        queryState.hasAppend,
        queryState.categories,
        queryState.tags,
        queryState.level,
        queryState.regionLimited
      );
      catalogItemCount = catalog.length;
      musicListPage = createMusicListPage(catalog, queryState, page);
    }

    logMusicListFilterDebug("data response", {
      region,
      page,
      queryState,
      hasFilters,
      durationMs: Math.round(performance.now() - startedAt),
      initialPageMode: usePaginatedList ? "paginated" : "catalog",
      catalogItemCount,
      itemCount: musicListPage.items.length,
      itemIds: musicListPage.items.map((item) => item.id),
      pagination: musicListPage.pagination
    });

    return jsonForEdge(event, musicListPage);
  } catch (error) {
    logMusicListFilterDebug("data exception", {
      region,
      page,
      queryState,
      hasFilters,
      error
    });
    if (error instanceof MusicRegionDataNotReadyError) {
      return Response.json({ error: true, code: "REGION_DATA_NOT_READY" }, { status: 503 });
    }
    return Response.json({ error: true }, { status: 500 });
  }
};
