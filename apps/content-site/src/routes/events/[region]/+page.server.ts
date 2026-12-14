import { getEventsByRegionList } from "@platform/sekai-master-api-sdk";
import { normalizeRegion } from "#lib/i18n/region.js";
import {
  createEventListRequestQuery,
  DEFAULT_EVENT_LIST_PAGE_SIZE,
  logEventListFilterDebug,
  parseEventListPage,
  parseEventListQueryState
} from "#lib/server/event-list.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import { fetchUnitProfiles, toUnitProfileMap } from "#lib/server/unit-profiles.js";
import type { PageServerLoad } from "./$types";
import { readRequestedListPage, skipWhenPastLastPage } from "#lib/server/list-page.js";
import { failedLoadFallback, failedWhenEmpty, holdForPageCache } from "#lib/server/page-cache.js";

const createEmptyPage = () => ({
  items: [],
  pagination: {
    page: 1,
    pageSize: DEFAULT_EVENT_LIST_PAGE_SIZE,
    hasNext: false,
    total: null,
    totalPages: null
  }
});

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const unitProfiles = fetchUnitProfiles(baseUrl, region)
    .then(failedWhenEmpty(locals))
    .then(toUnitProfileMap)
    .catch((error) => {
      logEventListFilterDebug("unit profile exception", {
        region,
        error
      });
      return failedLoadFallback(locals, {});
    });
  const queryState = parseEventListQueryState(url.searchParams);
  // In page mode the address names the page to show; otherwise the list starts at page 1.
  const requestedPage = readRequestedListPage(url, locals);
  const includeSpoilerContent = url.searchParams.get("spoiler") === "true";
  const requestQuery = createEventListRequestQuery(
    queryState,
    requestedPage,
    DEFAULT_EVENT_LIST_PAGE_SIZE,
    includeSpoilerContent
  );

  logEventListFilterDebug("initial request", {
    region,
    queryState,
    requestQuery
  });

  const initialPage: Promise<
    | { page: ReturnType<typeof parseEventListPage>; loadFailed: false }
    | { page: ReturnType<typeof createEmptyPage>; loadFailed: true }
  > = getEventsByRegionList({
    baseUrl,
    path: { region },
    query: requestQuery
  })
    .then((response) => {
      if (response.error) {
        logEventListFilterDebug("initial error", {
          region,
          queryState,
          error: response.error
        });

        return { page: createEmptyPage(), loadFailed: true as const };
      }

      const page = parseEventListPage(response.data, requestedPage, DEFAULT_EVENT_LIST_PAGE_SIZE);
      skipWhenPastLastPage(locals, requestedPage)(page);

      logEventListFilterDebug("initial response", {
        region,
        queryState,
        rawItemCount: response.data?.items?.length ?? null,
        itemCount: page.items.length,
        pagination: page.pagination
      });

      return { page, loadFailed: false as const };
    })
    .catch((error) => {
      logEventListFilterDebug("initial exception", {
        region,
        queryState,
        error
      });

      return { page: createEmptyPage(), loadFailed: true as const };
    });

  // Attach noop catch to prevent unhandled rejection before SvelteKit renders
  initialPage.catch(() => {});

  await holdForPageCache(locals, [initialPage, unitProfiles]);
  return {
    region,
    initialPage,
    initialQuery: queryState,
    unitProfiles: unitProfiles as unknown as ReturnType<typeof toUnitProfileMap>
  };
};
