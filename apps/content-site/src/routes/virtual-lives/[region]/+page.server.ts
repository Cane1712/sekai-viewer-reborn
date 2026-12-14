import { getVirtualLivesByRegionList } from "@platform/sekai-master-api-sdk";
import { normalizeRegion } from "#lib/i18n/region.js";
import {
  createVirtualLiveListRequestQuery,
  DEFAULT_VIRTUAL_LIVE_LIST_PAGE_SIZE,
  logVirtualLiveListFilterDebug,
  parseVirtualLiveListPage,
  parseVirtualLiveListQueryState
} from "#lib/server/virtual-live-list.js";
import { getMasterApiBaseUrl } from "#lib/server/config.js";
import type { PageServerLoad } from "./$types";
import { readRequestedListPage, skipWhenPastLastPage } from "#lib/server/list-page.js";
import { holdForPageCache } from "#lib/server/page-cache.js";

const createEmptyPage = () => ({
  items: [],
  pagination: {
    page: 1,
    pageSize: DEFAULT_VIRTUAL_LIVE_LIST_PAGE_SIZE,
    hasNext: false,
    total: null,
    totalPages: null
  }
});

export const load: PageServerLoad = async ({ params, url, locals }) => {
  const region = normalizeRegion(params.region);
  const baseUrl = getMasterApiBaseUrl();
  const queryState = parseVirtualLiveListQueryState(url.searchParams);
  // In page mode the address names the page to show; otherwise the list starts at page 1.
  const requestedPage = readRequestedListPage(url, locals);
  const includeSpoilerContent = url.searchParams.get("spoiler") === "true";
  const requestQuery = createVirtualLiveListRequestQuery(
    queryState,
    requestedPage,
    DEFAULT_VIRTUAL_LIVE_LIST_PAGE_SIZE,
    includeSpoilerContent
  );

  logVirtualLiveListFilterDebug("initial request", {
    region,
    queryState,
    requestQuery
  });

  const initialPage: Promise<
    | { page: ReturnType<typeof parseVirtualLiveListPage>; loadFailed: false }
    | { page: ReturnType<typeof createEmptyPage>; loadFailed: true }
  > = getVirtualLivesByRegionList({
    baseUrl,
    path: { region },
    query: requestQuery
  })
    .then((response) => {
      if (response.error) {
        logVirtualLiveListFilterDebug("initial error", {
          region,
          queryState,
          error: response.error
        });

        return { page: createEmptyPage(), loadFailed: true as const };
      }

      const page = parseVirtualLiveListPage(
        response.data,
        requestedPage,
        DEFAULT_VIRTUAL_LIVE_LIST_PAGE_SIZE
      );
      skipWhenPastLastPage(locals, requestedPage)(page);

      logVirtualLiveListFilterDebug("initial response", {
        region,
        queryState,
        rawItemCount: response.data?.items?.length ?? null,
        itemCount: page.items.length,
        pagination: page.pagination
      });

      return { page, loadFailed: false as const };
    })
    .catch((error) => {
      logVirtualLiveListFilterDebug("initial exception", {
        region,
        queryState,
        error
      });

      return { page: createEmptyPage(), loadFailed: true as const };
    });

  // Attach noop catch to prevent unhandled rejection before SvelteKit renders
  initialPage.catch(() => {});

  await holdForPageCache(locals, [initialPage]);
  return {
    region,
    initialPage,
    initialQuery: queryState
  };
};
