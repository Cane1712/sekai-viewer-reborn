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
import { parseListPageParam } from "#lib/list-paging.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchUnitProfiles, toUnitProfileMap } from "#lib/server/unit-profiles.js";
import type { PageServerLoad } from "./$types";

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

export const load: PageServerLoad = async ({ params, url }) => {
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const queryState = parseCardListQueryState(url.searchParams);
  const hasFilters = hasCardListFilters(queryState);
  const unitProfiles = fetchUnitProfiles(baseUrl, region)
    .then(toUnitProfileMap)
    .catch((error) => {
      logCardListFilterDebug("unit profile exception", {
        region,
        error
      });
      return {};
    });
  const filterMeta = unitProfiles
    .then((profiles) => getDefaultCardListFilterMeta(profiles))
    .catch((error) => {
      logCardListFilterDebug("filter metadata exception", {
        region,
        error
      });
      return getDefaultCardListFilterMeta({});
    });

  // Attach noop catch to prevent unhandled rejection before SvelteKit renders
  filterMeta.catch(() => {});

  logCardListFilterDebug("initial request", {
    region,
    queryState,
    hasFilters
  });

  // In page mode the address names the page to show; otherwise the list starts at page 1.
  const requestedPage = parseListPageParam(url.searchParams.get("page")) ?? 1;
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

  return {
    region,
    initialPage,
    initialQuery: queryState,
    filterMeta
  };
};
