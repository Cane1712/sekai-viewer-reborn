import { parseListPageParam } from "#lib/list-paging.js";
import { skipPageCache } from "#lib/server/page-cache.js";

/**
 * The page a list load shows for `url` (see `list-paging.ts`): the number in `?page=N` in page
 * mode, 1 without it. A `page` value that is not one positive integer written the canonical way
 * (`abc`, `0`, `01`, an empty value, or `page` given twice) still renders, but under an address
 * of its own, so the response is marked not cacheable instead of adding an edge entry for each
 * spelling of the same page.
 */
export const readRequestedListPage = (url: URL, locals: App.Locals): number => {
  const values = url.searchParams.getAll("page");
  if (values.length === 0) return 1;
  const page = parseListPageParam(values[0]);
  if (values.length !== 1 || page === null || String(page) !== values[0]) skipPageCache(locals);
  return page ?? 1;
};

/**
 * For the result of page `requestedPage` of a list: marks the response not cacheable when the
 * page is empty and not the first, because it is a page past the last one (an empty first page
 * is a filter that matches nothing and may be kept), and passes the result on unchanged. A
 * `null` result is a failed load, which `holdForPageCache` already keeps out of the cache.
 */
export const skipWhenPastLastPage =
  (locals: App.Locals, requestedPage: number) =>
  <T extends { items: readonly unknown[] } | null>(result: T): T => {
    if (requestedPage > 1 && result !== null && result.items.length === 0) skipPageCache(locals);
    return result;
  };
