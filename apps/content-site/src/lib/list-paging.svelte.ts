import { browser } from "$app/env";
import { goto } from "$app/navigation";
import { page } from "$app/state";
import { untrack } from "svelte";
import { getCurrentListUrl } from "./list-return.svelte.js";
import {
  parseListPageParam,
  readListPagingPreference,
  withListPage,
  writeListPagingPreference,
  type ListPagingMode
} from "./list-paging.js";

export type ListPagingOptions = {
  /** The list's address showing page `n` with its current sort and filters. */
  pageHref: (n: number) => string;
  /** The list's address without a page number, for scrolling. */
  scrollHref: () => string;
};

/**
 * A list page's scroll/page mode (see list-paging.ts). The address decides the mode:
 * `?page=N` is page mode. On an address without it, a viewer who chose page mode gets
 * page 1 named in the address; the server has already loaded page 1 then, so this is a
 * shallow change. Call during component setup.
 */
export const createListPaging = (options: ListPagingOptions) => {
  let mode = $state<ListPagingMode>(
    parseListPageParam(page.url.searchParams.get("page")) === null ? "scroll" : "pages"
  );

  $effect(() => {
    if (!browser) return;
    const hasPageParam = parseListPageParam(page.url.searchParams.get("page")) !== null;
    untrack(() => {
      if (hasPageParam) {
        mode = "pages";
        return;
      }
      if (readListPagingPreference() !== "pages") {
        mode = "scroll";
        return;
      }
      mode = "pages";
      const current = getCurrentListUrl();
      void goto(`${withListPage(`${current.pathname}${current.search}`, 1)}${current.hash}`, {
        shallow: true,
        replace: true
      });
    });
  });

  const setMode = (next: ListPagingMode): void => {
    if (next === mode) return;
    mode = next;
    writeListPagingPreference(next);
    // Either way the list starts over at its first page.
    void goto(next === "pages" ? options.pageHref(1) : options.scrollHref(), { replace: true });
  };

  return {
    get mode(): ListPagingMode {
      return mode;
    },
    /** Whether the list shows one numbered page instead of loading more as it scrolls. */
    get pages(): boolean {
      return mode === "pages";
    },
    toggle(): void {
      setMode(mode === "pages" ? "scroll" : "pages");
    },
    /** Reloads page `n` from the server, keeping the scroll position (for Try again). */
    retry(n: number): void {
      void goto(options.pageHref(n), { replace: true, reset: false, refreshAll: true });
    }
  };
};
