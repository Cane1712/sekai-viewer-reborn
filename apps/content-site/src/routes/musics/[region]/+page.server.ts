import { normalizeRegion } from "#lib/i18n/region.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import {
  canUsePaginatedMusicList,
  createMusicListPage,
  DEFAULT_MUSIC_LIST_PAGE_SIZE,
  fetchMusicCatalog,
  fetchMusicListPage,
  getDefaultMusicListFilterMeta,
  hasMusicListFilters,
  logMusicListFilterDebug,
  MusicRegionDataNotReadyError,
  parseMusicListQueryState
} from "#lib/server/music-list.js";
import type { MusicListPage } from "#lib/server/music-list.js";
import { fetchUnitProfiles, toUnitProfileMap } from "#lib/server/unit-profiles.js";
import type { PageServerLoad } from "./$types";
import { readRequestedListPage, skipWhenPastLastPage } from "#lib/server/list-page.js";
import { failedLoadFallback, failedWhenEmpty, holdForPageCache } from "#lib/server/page-cache.js";

type InitialPageResult =
  | { page: MusicListPage; loadFailed: false }
  | { page: MusicListPage; loadFailed: true; regionDataNotReady: boolean };

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const queryState = parseMusicListQueryState(url.searchParams, region);
  const hasFilters = hasMusicListFilters(queryState);

  logMusicListFilterDebug("initial request", {
    region,
    queryState,
    hasFilters,
    includeSpoilerContent: queryState.spoiler
  });

  const baseUrl = getMasterApiBaseUrl();
  const unitProfiles = fetchUnitProfiles(baseUrl, region)
    .then(failedWhenEmpty(locals))
    .then(toUnitProfileMap)
    .catch((error) => {
      logMusicListFilterDebug("unit profile exception", {
        region,
        error
      });
      return failedLoadFallback(locals, {});
    });

  // In page mode the address names the page to show; otherwise the list starts at page 1.
  const requestedPage = readRequestedListPage(url, locals);
  const usePaginatedInitialPage = canUsePaginatedMusicList(queryState);
  const initialPage: Promise<InitialPageResult> = (
    usePaginatedInitialPage
      ? fetchMusicListPage(baseUrl, region, queryState, requestedPage, DEFAULT_MUSIC_LIST_PAGE_SIZE)
      : fetchMusicCatalog(
          baseUrl,
          region,
          queryState.spoiler,
          queryState.hasAppend,
          queryState.categories,
          queryState.tags,
          queryState.level,
          queryState.regionLimited
        ).then((catalog) => createMusicListPage(catalog, queryState, requestedPage))
  )
    .then(skipWhenPastLastPage(locals, requestedPage))
    .then((page) => {
      logMusicListFilterDebug("initial response", {
        region,
        queryState,
        hasFilters,
        initialPageMode: usePaginatedInitialPage ? "paginated" : "catalog",
        itemCount: page.items.length,
        itemIds: page.items.map((item) => item.id),
        pagination: page.pagination
      });

      return { page, loadFailed: false as const };
    })
    .catch((error) => {
      logMusicListFilterDebug("initial exception", {
        region,
        queryState,
        hasFilters,
        error
      });

      return {
        page: createMusicListPage([], queryState, 1),
        loadFailed: true as const,
        regionDataNotReady: error instanceof MusicRegionDataNotReadyError
      };
    });

  // Attach noop catch to prevent unhandled rejection before SvelteKit renders
  initialPage.catch(() => {});

  await holdForPageCache(locals, [initialPage, unitProfiles]);
  return {
    region,
    initialPage,
    initialQuery: queryState,
    // Filter metadata is loaded only when the dialog opens; keep the initial
    // loader payload cheap and provide an empty, synchronous shape for typing.
    filterMeta: getDefaultMusicListFilterMeta(),
    unitProfiles: unitProfiles as unknown as ReturnType<typeof toUnitProfileMap>
  };
};
