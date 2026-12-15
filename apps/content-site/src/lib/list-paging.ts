/**
 * Catalogue lists either load more items as the user scrolls or show one numbered page at a
 * time. A list in page mode carries `?page=N` in its address, so a page can be linked, and
 * Back returns to the page the user came from. Each viewer's choice is kept in this browser
 * and applies to every list that offers it.
 */

export type ListPagingMode = "scroll" | "pages";

export const LIST_PAGING_STORAGE_KEY = "content-site:list-paging-mode";

/** The page number in a `page` query value, or null when it is missing or not a positive integer. */
export const parseListPageParam = (value: string | null | undefined): number | null => {
  if (!value || !/^\d+$/.test(value)) return null;
  const page = Number(value);
  return Number.isSafeInteger(page) && page >= 1 ? page : null;
};

/** The saved choice, or scrolling when there is none or storage is unavailable. */
export const readListPagingPreference = (storage?: Pick<Storage, "getItem">): ListPagingMode => {
  try {
    const value = (storage ?? window.localStorage).getItem(LIST_PAGING_STORAGE_KEY);
    return value === "pages" ? "pages" : "scroll";
  } catch {
    return "scroll";
  }
};

export const writeListPagingPreference = (
  mode: ListPagingMode,
  storage?: Pick<Storage, "setItem">
): void => {
  try {
    (storage ?? window.localStorage).setItem(LIST_PAGING_STORAGE_KEY, mode);
  } catch {
    // Storage can be full or blocked; the choice then lasts only for this page.
  }
};

/** `href` with its `page` parameter set to `page`. */
export const withListPage = (href: string, page: number): string => {
  const queryStart = href.indexOf("?");
  const path = queryStart === -1 ? href : href.slice(0, queryStart);
  const params = new URLSearchParams(queryStart === -1 ? "" : href.slice(queryStart + 1));
  params.set("page", String(page));
  return `${path}?${params.toString()}`;
};
