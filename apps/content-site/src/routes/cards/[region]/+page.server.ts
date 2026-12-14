import { getCardsByRegionList } from "@platform/sekai-master-api-sdk";
import { normalizeRegion } from "#lib/i18n/region.js";
import {
  createCardListRequestQuery,
  DEFAULT_CARD_LIST_PAGE_SIZE,
  getDefaultCardListFilterMeta,
  hasCardListFilters,
  logCardListFilterDebug,
  parseCardListPage,
  parseCardListQueryState,
  type CardListPage
} from "#lib/server/card-list.js";
import { readRequestedListPage, skipWhenPastLastPage } from "#lib/server/list-page.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchMissionCharacterOptions } from "#lib/server/mission-characters.js";
import { fetchUnitProfiles, toUnitProfileMap } from "#lib/server/unit-profiles.js";
import type { PageServerLoad } from "./$types";
import { failedLoadFallback, failedWhenEmpty, holdForPageCache } from "#lib/server/page-cache.js";

const createEmptyPage = (): CardListPage => ({
  items: [],
  pagination: {
    page: 1,
    pageSize: DEFAULT_CARD_LIST_PAGE_SIZE,
    hasNext: false,
    total: null,
    totalPages: null
  }
});

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const queryState = parseCardListQueryState(url.searchParams);
  const hasFilters = hasCardListFilters(queryState);
  const unitProfiles = fetchUnitProfiles(baseUrl, region)
    .then(failedWhenEmpty(locals))
    .then(toUnitProfileMap)
    .catch((error) => {
      logCardListFilterDebug("unit profile exception", {
        region,
        error
      });
      return failedLoadFallback(locals, {});
    });
  const characterNames = fetchMissionCharacterOptions(baseUrl, region)
    .then(failedWhenEmpty(locals))
    .then((options) => new Map(options.map((option) => [String(option.id), option.name])))
    .catch((error) => {
      logCardListFilterDebug("character names exception", { region, error });
      return failedLoadFallback(locals, new Map<string, string>());
    });
  const filterMeta = Promise.all([unitProfiles, characterNames])
    .then(([profiles, names]) => getDefaultCardListFilterMeta(profiles, names))
    .catch((error) => {
      logCardListFilterDebug("filter metadata exception", {
        region,
        error
      });
      return failedLoadFallback(locals, getDefaultCardListFilterMeta({}));
    });

  // Attach noop catch to prevent unhandled rejection before SvelteKit renders
  filterMeta.catch(() => {});

  logCardListFilterDebug("initial request", {
    region,
    queryState,
    hasFilters
  });

  // In page mode the address names the page to show; otherwise the list starts at page 1.
  const requestedPage = readRequestedListPage(url, locals);
  const requestQuery = createCardListRequestQuery(
    queryState,
    requestedPage,
    DEFAULT_CARD_LIST_PAGE_SIZE
  );

  const initialPage: Promise<
    | { page: ReturnType<typeof parseCardListPage>; loadFailed: false }
    | { page: CardListPage; loadFailed: true }
  > = getCardsByRegionList({
    baseUrl,
    path: { region },
    query: requestQuery
  })
    .then((response) => {
      if (response.error) {
        logCardListFilterDebug("initial error", {
          region,
          queryState,
          error: response.error
        });

        return { page: createEmptyPage(), loadFailed: true as const };
      }

      const page = parseCardListPage(response.data, requestedPage, DEFAULT_CARD_LIST_PAGE_SIZE);
      skipWhenPastLastPage(locals, requestedPage)(page);

      logCardListFilterDebug("initial response", {
        region,
        queryState,
        hasFilters,
        rawItemCount: response.data?.items?.length ?? null,
        parsedItemCount: page.items.length,
        pagination: page.pagination
      });

      return { page, loadFailed: false as const };
    })
    .catch((error) => {
      logCardListFilterDebug("initial exception", {
        region,
        queryState,
        error
      });

      return { page: createEmptyPage(), loadFailed: true as const };
    });

  // Attach noop catch to prevent unhandled rejection before SvelteKit renders
  initialPage.catch(() => {});

  await holdForPageCache(locals, [initialPage, filterMeta]);
  return {
    region,
    initialPage,
    initialQuery: queryState,
    filterMeta
  };
};
