// List page controllers for `ClassicListGrid`. Both follow the list mode setting and keep the
// list through `createListReturn`, so going Back from a detail page restores the same items at
// the same scroll position. Construct either during component setup.
import { goto } from "$app/navigation";
import { page } from "$app/state";
import { onMount, untrack } from "svelte";
import { createListReturn, getCurrentListUrl } from "#content/lib/list-return.svelte.js";
import {
  PagedList,
  type PagedListSnapshot,
  type PagedResult
} from "#content/lib/paged-list.svelte.js";
import { listModeSetting, type ClassicListMode } from "./list-mode.svelte.js";

type Status = "loading" | "error" | "ready";

type UrlLike = {
  readonly href: string;
  readonly searchParams: { get(name: string): string | null };
};

const readPageParam = (url: UrlLike): number => {
  const value = Number(url.searchParams.get("page"));
  return Number.isSafeInteger(value) && value > 0 ? value : 1;
};

/** The URL of the current list at another page; page 1 drops the parameter. */
export const listPageHref = (url: UrlLike, target: number): string => {
  // A one-off URL built and read here; nothing reacts to it.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const next = new URL(url.href);
  if (target <= 1) next.searchParams.delete("page");
  else next.searchParams.set("page", String(target));
  return `${next.pathname}${next.search}${next.hash}`;
};

/**
 * The mode a list shows: the saved setting once the browser has read it; before that (server
 * render and hydration) numbered pages only when the URL asks for a page.
 */
export class ClassicListModeState {
  constructor() {
    onMount(() => listModeSetting.load());
    // A list in infinite mode starts at the top: a `?page=` left from pages mode is dropped.
    $effect(() => {
      if (!listModeSetting.loaded || listModeSetting.mode !== "infinite") return;
      const url = getCurrentListUrl();
      if (url.searchParams.get("page") === null) return;
      void goto(listPageHref(url, 1), { replace: true, reset: false });
    });
  }

  get current(): ClassicListMode {
    if (listModeSetting.loaded) return listModeSetting.mode;
    return page.url.searchParams.has("page") ? "pages" : "infinite";
  }

  /** The page the URL asks for (1 without `?page=`). */
  get page(): number {
    return readPageParam(getCurrentListUrl());
  }

  hrefForPage = (target: number): string => listPageHref(getCurrentListUrl(), target);
}

type CommonOptions = {
  /** Whether spoilers show; a list kept under the other setting is not restored. */
  spoiler?: () => boolean;
};

export type ClassicRemoteListOptions<T> = CommonOptions & {
  keyOf: (item: T) => string | number;
  /**
   * The streamed first page from the route's loader (for the URL's `?page=` in pages mode). A
   * new value, after any navigation that reran the loader, starts the list again.
   */
  firstPage: () => Promise<PagedResult<T> | null> | PagedResult<T> | null;
  /** Loads another page of the same filters from the route's data endpoint. */
  fetchPage: (page: number) => Promise<PagedResult<T>>;
};

type RemoteReturnState<T> = {
  list: PagedListSnapshot<T>;
  total: number | null;
  pageSize: number;
  /** The `?page=` shown in pages mode; the shared return key leaves the page out. */
  shownPage: number | null;
};

/** A server-paged list from a `data/+server.ts` endpoint; the loader streams the first page. */
export class ClassicRemoteList<T> {
  readonly mode = new ClassicListModeState();
  /** The results element (bind ClassicListGrid's `root` to it). */
  root = $state<HTMLElement | null>(null);
  readonly #list: PagedList<T>;
  readonly #fetchPage: (page: number) => Promise<PagedResult<T>>;
  // The shared PagedList keeps no total; the first page's pagination is read here instead.
  #total = $state<number | null>(null);
  #pageSize = $state(0);
  #resetId = 0;

  constructor(options: ClassicRemoteListOptions<T>) {
    this.#list = new PagedList<T>(options.keyOf);
    this.#fetchPage = options.fetchPage;
    const shownPage = (): number | null => (this.mode.current === "pages" ? this.mode.page : null);
    const listReturn = createListReturn<RemoteReturnState<T>>({
      root: () => this.root,
      spoiler: options.spoiler ?? (() => false),
      capture: () => {
        const snapshot = this.#list.snapshot();
        return snapshot
          ? {
              itemCount: snapshot.items.length,
              state: {
                list: snapshot,
                total: this.#total,
                pageSize: this.#pageSize,
                shownPage: shownPage()
              }
            }
          : null;
      }
    });
    $effect(() => {
      const firstPage = options.firstPage();
      const kept = listReturn.take();
      untrack(() => {
        const resetId = ++this.#resetId;
        // A list kept at another numbered page is not this page's list.
        const restored = kept && kept.shownPage === shownPage() ? kept : null;
        if (restored) {
          this.#list.restore(restored.list);
          this.#total = restored.total;
          this.#pageSize = restored.pageSize;
          return;
        }
        this.#total = null;
        const first = Promise.resolve(firstPage);
        this.#list.reset(first);
        first.then(
          (result) => {
            if (resetId !== this.#resetId || !result) return;
            this.#total = result.pagination.total;
            this.#pageSize = result.pagination.pageSize;
          },
          () => undefined
        );
      });
    });
  }

  get items(): T[] {
    return this.#list.items;
  }
  get status(): Status {
    return this.#list.status;
  }
  get hasNext(): boolean {
    return this.#list.hasNext;
  }
  /** The total for the current filters, or null until known (or when the API leaves it out). */
  get total(): number | null {
    return this.#total;
  }
  get pageCount(): number {
    const total = this.#total;
    const pageSize = this.#pageSize;
    if (total !== null && pageSize > 0) return Math.max(1, Math.ceil(total / pageSize));
    return this.mode.page + (this.#list.hasNext ? 1 : 0);
  }

  loadMore = (): Promise<void> => this.#list.loadMore(this.#fetchPage);

  /** The props `ClassicListGrid` takes from the list (all but `root`, which is bound). */
  get gridProps() {
    return {
      items: this.#list.items,
      status: this.#list.status,
      hasMore: this.#list.hasNext,
      loadingMore: this.#list.isLoadingMore,
      loadMoreError: this.#list.loadMoreError,
      onloadmore: this.loadMore,
      mode: this.mode.current,
      page: this.mode.page,
      pageCount: this.pageCount,
      hrefForPage: this.mode.hrefForPage
    };
  }
}

export type ClassicLocalListOptions<T> = CommonOptions & {
  /** The whole list from the loader (streamed or not); null means it failed. */
  source: () => Promise<readonly T[] | null> | readonly T[] | null;
  /** The filtered and sorted view of the whole list. */
  view?: (all: readonly T[]) => readonly T[];
  /** Items per page, and per step of infinite scroll. */
  pageSize?: number;
  /** Changes when the filters change without a new source; the list starts from the top. */
  resetKey?: () => unknown;
};

type LocalReturnState<T> = { all: readonly T[]; revealed: number };

/** A list the loader returns whole (comics), shown in pages of `pageSize`. */
export class ClassicLocalList<T> {
  readonly mode = new ClassicListModeState();
  root = $state<HTMLElement | null>(null);
  readonly pageSize: number;
  #all = $state.raw<readonly T[]>([]);
  #status = $state<Status>("loading");
  #revealed = $state(0);
  readonly #view: (all: readonly T[]) => readonly T[];
  #filtered = $derived.by(() => this.#view(this.#all));

  constructor(options: ClassicLocalListOptions<T>) {
    this.pageSize = options.pageSize ?? 12;
    this.#view = options.view ?? ((all) => all);
    this.#revealed = this.pageSize;
    const listReturn = createListReturn<LocalReturnState<T>>({
      root: () => this.root,
      spoiler: options.spoiler ?? (() => false),
      capture: () =>
        this.#status === "ready"
          ? { itemCount: this.#revealed, state: { all: this.#all, revealed: this.#revealed } }
          : null
    });
    $effect(() => {
      const source = options.source();
      const restored = listReturn.take();
      let active = true;
      untrack(() => {
        if (restored) {
          this.#all = restored.all;
          this.#revealed = restored.revealed;
          this.#status = "ready";
          return;
        }
        this.#revealed = this.pageSize;
        this.#status = "loading";
        void Promise.resolve(source).then(
          (value) => {
            if (!active) return;
            this.#all = value ?? [];
            this.#status = value ? "ready" : "error";
          },
          () => {
            if (active) this.#status = "error";
          }
        );
      });
      return () => {
        active = false;
      };
    });
    if (options.resetKey) {
      const resetKey = options.resetKey;
      let first = true;
      $effect(() => {
        resetKey();
        if (first) {
          first = false;
          return;
        }
        untrack(() => (this.#revealed = this.pageSize));
      });
    }
  }

  get status(): Status {
    return this.#status;
  }
  get filtered(): readonly T[] {
    return this.#filtered;
  }
  get total(): number | null {
    return this.#status === "ready" ? this.#filtered.length : null;
  }
  get pageCount(): number {
    return Math.max(1, Math.ceil(this.#filtered.length / this.pageSize));
  }
  /** The items shown now: the revealed ones, or the current page. */
  get items(): readonly T[] {
    if (this.mode.current === "pages") {
      const start = (Math.min(this.mode.page, this.pageCount) - 1) * this.pageSize;
      return this.#filtered.slice(start, start + this.pageSize);
    }
    return this.#filtered.slice(0, this.#revealed);
  }
  get hasNext(): boolean {
    return this.#revealed < this.#filtered.length;
  }

  loadMore = async (): Promise<void> => {
    this.#revealed += this.pageSize;
  };

  get gridProps() {
    return {
      items: this.items,
      status: this.#status,
      hasMore: this.hasNext,
      loadingMore: false,
      loadMoreError: false,
      onloadmore: this.loadMore,
      mode: this.mode.current,
      page: this.mode.page,
      pageCount: this.pageCount,
      hrefForPage: this.mode.hrefForPage
    };
  }
}
