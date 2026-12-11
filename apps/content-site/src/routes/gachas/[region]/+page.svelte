<script lang="ts">
  import { browser } from "$app/env";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { untrack } from "svelte";
  import { SvelteSet, SvelteURLSearchParams } from "svelte/reactivity";
  import Icon from "@iconify/svelte";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import GachaListCard from "#lib/components/gacha/GachaListCard.svelte";
  import { LIST_CARD_ID_CLASS } from "@platform/ui-shell";
  import ActiveFilterBar from "#lib/components/shared/ActiveFilterBar.svelte";
  import {
    buildActiveFilterChips,
    getActiveFilterCount,
    ignoreUnhandledFilterGroup,
    type ActiveFilterChip
  } from "#lib/components/shared/active-filter-bar.js";
  import ListPager from "#lib/components/shared/ListPager.svelte";
  import ListToolbarButton from "#lib/components/shared/ListToolbarButton.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator, getLocalI18nMessages } from "#lib/i18n/runtime.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import { getGachaStatus } from "#lib/domain/gacha-schedule.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { createListPaging } from "#lib/list-paging.svelte.js";
  import { createListReturn } from "#lib/list-return.svelte.js";
  import type { PageData } from "./$types";

  import type {
    GachaListPage,
    GachaListItem as GachaListItemType
  } from "#lib/server/gacha-list.js";

  type GachaListPagePayload = GachaListPage;
  type GachaListItem = GachaListItemType;
  type GachaListSortBy = "id" | "startAt";
  type GachaListSortOrder = "asc" | "desc";

  let { data }: { data: PageData } = $props();
  const fallbackMessages = getLocalI18nMessages(["common", "gacha", "error"]);
  const resolveStreamingMessages = (
    messagesOrPromise: typeof data.i18nMessages
  ): Record<string, string> =>
    messagesOrPromise instanceof Promise ? fallbackMessages : messagesOrPromise;
  let translationRequestId = 0;
  let initialPageRequestId = 0;
  let listRequestId = 0;
  let currentMessages = $state<Record<string, string>>(
    resolveStreamingMessages(untrack(() => data.i18nMessages))
  );
  const gachaListLoadingFallback = "Loading gachas...";
  const getInitialI18nText = (key: string, fallback?: string): string =>
    createI18nTranslator(data.uiLocale, currentMessages)(key, fallback);
  let items = $state<GachaListItem[]>([]);
  let currentPage = $state(1);
  let hasNext = $state(false);
  let total = $state<number | null>(null);
  let totalPages = $state<number | null>(null);
  // Scrolling loads more items into one list; page mode shows one numbered page (?page=N).
  const paging = createListPaging({
    pageHref: (pageNumber) => getPageHref(pageNumber),
    scrollHref: () => getGachaListHref(data.region)
  });
  const pagesMode = $derived(paging.pages);
  let isLoading = $state(false);
  let isInitialLoading = $state(true);
  let isReloadingFirstPage = $state(false);
  let errorMessage = $state<string | null>(null);
  let sentinel: HTMLDivElement | null = $state(null);
  let resultsField: HTMLDivElement | null = $state(null);
  let isLoadMoreHintVisible = $state(false);
  let isTouchPointer = $state(false);
  let lastTouchY = $state<number | null>(null);
  let sortBy = $state<GachaListSortBy>("startAt");
  let sortOrder = $state<GachaListSortOrder>("desc");
  let ongoingFilter = $state(false);
  let ongoingFilterDraft = $state(false);
  let filterDialog: HTMLDialogElement | null = $state(null);
  let hasTriedRestorePersistedSort = $state(false);
  let spoilerContentAppliedState = $state<boolean | null>(null);
  let homeLabel = $state(getInitialI18nText("shared.shell.home"));
  let idLabel = $state(getInitialI18nText("idLabel"));
  let gachaListTitle = $state(getInitialI18nText("navigation.gachas"));
  let gachaListEmpty = $state(getInitialI18nText("gachaListEmpty"));
  let gachaListLoading = $state(getInitialI18nText("gachaListLoading"));
  let gachaListLoadingMore = $state(getInitialI18nText("gachaListLoadingMore"));
  let listLoadMoreHintDesktop = $state(getInitialI18nText("listLoadMoreHintDesktop"));
  let listLoadMoreHintMobile = $state(getInitialI18nText("listLoadMoreHintMobile"));
  let gachaListLoadFailed = $state(getInitialI18nText("gachaListLoadFailed"));
  let listRetry = $state(getInitialI18nText("shared.action.retry"));
  let gachaListEnd = $state(getInitialI18nText("gachaListEnd"));
  let listSortById = $state(getInitialI18nText("listSortById"));
  let gachaListSortByStartAt = $state(getInitialI18nText("gachaListSortByStartAt"));
  let listOpenFilters = $state(getInitialI18nText("listOpenFilters"));
  let listFiltersTitle = $state(getInitialI18nText("listFiltersTitle"));
  let closeLabel = $state(getInitialI18nText("shared.action.close"));
  let listFilterReset = $state(getInitialI18nText("listFilterReset"));
  let listFilterApply = $state(getInitialI18nText("listFilterApply"));
  let gachaListFilterOngoing = $state(getInitialI18nText("gachaListFilterOngoing"));
  let spoilerContentLabel = $state(getInitialI18nText("spoilerContent"));
  let currentGachaLabel = $state(getInitialI18nText("currentGachaLabel"));
  let upcomingGachaLabel = $state(getInitialI18nText("gachaStatus.upcoming"));
  let gachaPermanentLabel = $state(getInitialI18nText("gachaPermanent"));
  let clearAllLabel = $state(getInitialI18nText("listFilterClearAll"));
  const tf = $derived(
    createI18nFormatter(data.uiLocale, createI18nTranslator(data.uiLocale, currentMessages))
  );
  const contentDisplaySettings = getContentDisplaySettings();

  const currentGachaIds = $derived.by(() => {
    const now = Date.now();
    const ids = new SvelteSet<string>();
    for (const item of items) {
      if (getGachaStatus(item.startAt, item.endAt, now) === "current") {
        ids.add(item.id);
      }
    }
    return ids;
  });

  const isSpoilerGacha = (item: GachaListItem): boolean =>
    getGachaStatus(item.startAt, item.endAt) === "upcoming";

  const visibleItems = $derived.by(() => {
    const base = contentDisplaySettings.showSpoilerContent
      ? items
      : items.filter((item) => !isSpoilerGacha(item));

    if (!contentDisplaySettings.ongoingFirst) {
      return base;
    }

    const ongoing: GachaListItem[] = [];
    const rest: GachaListItem[] = [];
    for (const item of base) {
      if (currentGachaIds.has(item.id)) {
        ongoing.push(item);
      } else {
        rest.push(item);
      }
    }
    return [...ongoing, ...rest];
  });

  const hasNonDefaultSort = (): boolean => sortBy !== "startAt" || sortOrder !== "desc";

  const hasExplicitQueryStateInUrl = (): boolean => {
    if (!browser) {
      return false;
    }

    const searchParams = new URLSearchParams(window.location.search);
    return ["sort_by", "sort_order", "ongoing", "spoiler"].some((key) => searchParams.has(key));
  };

  const getSortStorageKey = (): string => `content-site:gacha-list-sort:${data.region}`;

  const getCurrentListIdentity = (): string =>
    JSON.stringify({
      region: data.region,
      sortBy,
      sortOrder,
      ongoing: ongoingFilter,
      spoiler: contentDisplaySettings.showSpoilerContent
    });

  const beginListRequest = (): number => {
    listRequestId += 1;
    return listRequestId;
  };

  const isCurrentListRequest = (requestId: number, listIdentity: string): boolean =>
    requestId === listRequestId && listIdentity === getCurrentListIdentity();

  const resetListStateForNavigation = (): void => {
    items = [];
    currentPage = 1;
    hasNext = false;
    total = null;
    isLoading = false;
    isInitialLoading = true;
    isReloadingFirstPage = false;
    errorMessage = null;
    isLoadMoreHintVisible = false;
    lastTouchY = null;
  };

  const persistAppliedSort = (): void => {
    if (!browser) {
      return;
    }

    window.localStorage.setItem(getSortStorageKey(), JSON.stringify({ sortBy, sortOrder }));
  };

  const restorePersistedSort = (): boolean => {
    if (!browser) {
      return false;
    }

    const raw = window.localStorage.getItem(getSortStorageKey());
    if (!raw) {
      return false;
    }

    try {
      const parsed = JSON.parse(raw) as {
        sortBy?: unknown;
        sortOrder?: unknown;
      };

      const nextSortBy = parsed.sortBy === "id" ? "id" : "startAt";
      const nextSortOrder = parsed.sortOrder === "asc" ? "asc" : "desc";

      if (nextSortBy === sortBy && nextSortOrder === sortOrder) {
        return false;
      }

      sortBy = nextSortBy;
      sortOrder = nextSortOrder;
      return true;
    } catch {
      return false;
    }
  };

  const applyInitialPage = (page: GachaListPagePayload, loadFailed: boolean): void => {
    items = page.items;
    currentPage = page.pagination.page;
    hasNext = page.pagination.hasNext;
    total = page.pagination.total;
    totalPages = page.pagination.totalPages ?? null;
    sortBy = data.initialQuery.sortBy;
    sortOrder = data.initialQuery.sortOrder;
    ongoingFilter = data.initialQuery.ongoing;
    ongoingFilterDraft = ongoingFilter;
    errorMessage = loadFailed ? getInitialI18nText("gachaListLoadFailed") : null;
    isInitialLoading = false;

    if (browser && hasExplicitQueryStateInUrl()) {
      persistAppliedSort();
    }
  };

  type InitialPageResult =
    | { page: GachaListPagePayload; loadFailed: false }
    | { page: GachaListPagePayload; loadFailed: true };

  const hydrateFromInitialPage = (result: InitialPageResult): void => {
    applyInitialPage(result.page, result.loadFailed);
  };

  type GachaListReturnState = {
    items: GachaListItem[];
    page: number;
    hasNext: boolean;
    total: number | null;
    totalPages?: number | null;
    sortBy: GachaListSortBy;
    sortOrder: GachaListSortOrder;
    ongoing: boolean;
  };

  // Coming back through history shows the list as it was left instead of reloading it.
  const listReturn = createListReturn<GachaListReturnState>({
    root: () => resultsField,
    spoiler: () => contentDisplaySettings.showSpoilerContent,
    capture: () =>
      isInitialLoading || isReloadingFirstPage || errorMessage
        ? null
        : {
            itemCount: items.length,
            state: {
              items: $state.snapshot(items) as GachaListItem[],
              page: currentPage,
              hasNext,
              total,
              totalPages,
              sortBy,
              sortOrder,
              ongoing: ongoingFilter
            }
          }
  });

  const applyReturnedList = (restored: GachaListReturnState): void => {
    items = restored.items;
    currentPage = restored.page;
    hasNext = restored.hasNext;
    total = restored.total;
    totalPages = restored.totalPages ?? null;
    isLoading = false;
    isInitialLoading = false;
    isReloadingFirstPage = false;
    errorMessage = null;
    isLoadMoreHintVisible = false;
    lastTouchY = null;
    sortBy = restored.sortBy;
    sortOrder = restored.sortOrder;
    ongoingFilter = restored.ongoing;
    ongoingFilterDraft = restored.ongoing;
    // The kept list already reflects the stored sort and the spoiler setting.
    hasTriedRestorePersistedSort = true;
    spoilerContentAppliedState = contentDisplaySettings.showSpoilerContent;
  };

  $effect(() => {
    // data.initialPage is a streaming Promise at runtime, but SvelteKit's
    // generated types unwrap it. Cast to access .then() for streaming hydration.
    const streaming = data.initialPage as unknown as Promise<InitialPageResult>;
    const requestId = initialPageRequestId + 1;
    initialPageRequestId = requestId;
    const listRequestIdForInitialPage = beginListRequest();
    const restored = listReturn.take();
    if (restored) {
      untrack(() => applyReturnedList(restored));
      return;
    }
    resetListStateForNavigation();

    streaming.then((result) => {
      if (requestId !== initialPageRequestId || listRequestIdForInitialPage !== listRequestId) {
        return;
      }

      hydrateFromInitialPage(result);
    });
  });

  $effect(() => {
    if (!browser || hasTriedRestorePersistedSort) {
      return;
    }

    hasTriedRestorePersistedSort = true;

    if (hasNonDefaultSort()) {
      return;
    }

    if (restorePersistedSort()) {
      persistAppliedSort();
      void reloadFirstPage();
    }
  });

  $effect(() => {
    const requestId = ++translationRequestId;
    const messagesOrPromise = data.i18nMessages;
    void refreshPageTranslations(data.uiLocale, messagesOrPromise, requestId);
  });

  $effect(() => {
    if (!browser || !sentinel || !hasNext) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        isLoadMoreHintVisible = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.96 }
    );

    observer.observe(sentinel);

    return () => {
      observer.disconnect();
    };
  });

  $effect(() => {
    if (!browser) {
      return;
    }

    isTouchPointer = window.matchMedia("(pointer: coarse)").matches;
  });

  $effect(() => {
    if (!browser || !hasNext || pagesMode) {
      return;
    }

    const triggerLoadMore = (): void => {
      if (!isLoadMoreHintVisible || isLoading || !hasNext) {
        return;
      }

      void loadNextPage();
    };

    const handleWheel = (event: WheelEvent): void => {
      if (event.deltaY > 0) {
        triggerLoadMore();
      }
    };

    const handleTouchStart = (event: TouchEvent): void => {
      lastTouchY = event.touches[0]?.clientY ?? null;
    };

    const handleTouchMove = (event: TouchEvent): void => {
      const nextTouchY = event.touches[0]?.clientY ?? null;
      if (lastTouchY === null || nextTouchY === null) {
        lastTouchY = nextTouchY;
        return;
      }

      const deltaY = lastTouchY - nextTouchY;
      lastTouchY = nextTouchY;
      if (deltaY > 12) {
        triggerLoadMore();
      }
    };

    const handleTouchEnd = (): void => {
      lastTouchY = null;
    };

    window.addEventListener("wheel", handleWheel, { passive: true });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });

    return () => {
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  });

  $effect(() => {
    if (!browser) {
      return;
    }

    const nextShowSpoilerContent = contentDisplaySettings.showSpoilerContent;
    if (spoilerContentAppliedState === nextShowSpoilerContent) {
      return;
    }

    spoilerContentAppliedState = nextShowSpoilerContent;

    const hasSpoilerQueryParam =
      new URL(window.location.href).searchParams.get("spoiler") === "true";
    if (hasSpoilerQueryParam !== nextShowSpoilerContent) {
      void reloadFirstPage();
    }
  });

  const applyTranslations = (translate: (key: string, fallback?: string) => string): void => {
    homeLabel = translate("shared.shell.home");
    idLabel = translate("idLabel");
    gachaListTitle = translate("navigation.gachas");
    gachaListEmpty = translate("gachaListEmpty");
    gachaListLoading = translate("gachaListLoading", gachaListLoadingFallback);
    gachaListLoadingMore = translate("gachaListLoadingMore");
    listLoadMoreHintDesktop = translate("listLoadMoreHintDesktop");
    listLoadMoreHintMobile = translate("listLoadMoreHintMobile");
    gachaListLoadFailed = translate("gachaListLoadFailed");
    listRetry = translate("shared.action.retry");
    gachaListEnd = translate("gachaListEnd");
    listSortById = translate("listSortById");
    gachaListSortByStartAt = translate("gachaListSortByStartAt");
    listOpenFilters = translate("listOpenFilters");
    listFiltersTitle = translate("listFiltersTitle");
    closeLabel = translate("shared.action.close");
    listFilterReset = translate("listFilterReset");
    listFilterApply = translate("listFilterApply");
    gachaListFilterOngoing = translate("gachaListFilterOngoing");
    spoilerContentLabel = translate("spoilerContent");
    currentGachaLabel = translate("currentGachaLabel");
    upcomingGachaLabel = translate("gachaStatus.upcoming");
    gachaPermanentLabel = translate("gachaPermanent");
    clearAllLabel = translate("listFilterClearAll");
  };

  const refreshPageTranslations = async (
    localeValue: string,
    messagesOrPromise: typeof data.i18nMessages,
    requestId: number
  ): Promise<void> => {
    let messages: Record<string, string>;
    try {
      messages = await messagesOrPromise;
    } catch {
      return;
    }
    if (requestId !== translationRequestId) return;
    const locale = localeValue;
    currentMessages = messages;
    applyTranslations(createI18nTranslator(locale, messages));
  };

  const createListSearchParams = (page: number): SvelteURLSearchParams => {
    const searchParams = new SvelteURLSearchParams();
    searchParams.set("page", String(page));
    searchParams.set("sort_by", sortBy);
    searchParams.set("sort_order", sortOrder);
    searchParams.set("spoiler", String(contentDisplaySettings.showSpoilerContent));
    if (ongoingFilter) {
      searchParams.set("ongoing", "true");
    }

    return searchParams;
  };

  const getPageHref = (pageNumber: number): string =>
    `${resolve("/gachas/[region]", { region: data.region })}?${createListSearchParams(pageNumber).toString()}`;
  const getDataHref = (page: number): string => {
    const searchParams = createListSearchParams(page);
    return `${resolve("/gachas/[region]/data", { region: data.region })}?${searchParams.toString()}`;
  };

  const syncPageUrl = (): void => {
    if (!browser) {
      return;
    }

    const searchParams = createListSearchParams(currentPage);
    if (!pagesMode) {
      searchParams.delete("page");
    }
    const pathname = resolve("/gachas/[region]", { region: data.region });
    const query = searchParams.toString();
    const nextUrl = query.length > 0 ? `${pathname}?${query}` : pathname;
    goto(nextUrl, { shallow: true, replace: true });
  };

  const getBreadcrumbItems = () => [
    {
      label: homeLabel,
      href: resolve("/")
    },
    {
      label: gachaListTitle
    }
  ];

  const getGachaListHref = (region: string): string => {
    const searchParams = createListSearchParams(1);
    searchParams.delete("page");
    const query = searchParams.toString();
    const pathname = resolve("/gachas/[region]", { region });
    return query.length > 0 ? `${pathname}?${query}` : pathname;
  };

  const getRegionBadgeOptions = (): RegionBadgeOption[] =>
    supportedRegions.map((regionOption) =>
      regionOption === data.region
        ? {
            key: regionOption,
            label: regionLabels[regionOption],
            active: true
          }
        : {
            key: regionOption,
            label: regionLabels[regionOption],
            href: getGachaListHref(regionOption),
            active: false
          }
    );

  const mergeItems = (
    currentItems: GachaListItem[],
    nextItems: GachaListItem[]
  ): GachaListItem[] => {
    const existingIds = new Set(currentItems.map((item) => item.id));
    return [...currentItems, ...nextItems.filter((item) => !existingIds.has(item.id))];
  };

  const loadNextPage = async (): Promise<void> => {
    if (isLoading || !hasNext) {
      return;
    }

    const requestId = beginListRequest();
    const listIdentity = getCurrentListIdentity();
    isLoading = true;
    isLoadMoreHintVisible = false;
    errorMessage = null;

    try {
      const response = await fetch(getDataHref(currentPage + 1));
      if (!response.ok) {
        throw new Error("Failed to load gacha list page.");
      }

      const nextPage = (await response.json()) as GachaListPagePayload;
      if (!isCurrentListRequest(requestId, listIdentity)) {
        return;
      }

      items = mergeItems(items, nextPage.items);
      currentPage = nextPage.pagination.page;
      hasNext = nextPage.pagination.hasNext;
    } catch {
      if (isCurrentListRequest(requestId, listIdentity)) {
        errorMessage = gachaListLoadFailed;
      }
    } finally {
      if (isCurrentListRequest(requestId, listIdentity)) {
        isLoading = false;
      }
    }
  };

  const reloadFirstPage = async (): Promise<void> => {
    if (isLoading) {
      return;
    }

    const requestId = beginListRequest();
    const listIdentity = getCurrentListIdentity();
    isLoading = true;
    isReloadingFirstPage = true;
    errorMessage = null;
    isLoadMoreHintVisible = false;

    try {
      const response = await fetch(getDataHref(1));
      if (!response.ok) {
        throw new Error("Failed to load first gacha list page.");
      }

      const nextPage = (await response.json()) as GachaListPagePayload;
      if (!isCurrentListRequest(requestId, listIdentity)) {
        return;
      }

      items = nextPage.items;
      currentPage = nextPage.pagination.page;
      hasNext = nextPage.pagination.hasNext;
      total = nextPage.pagination.total;
      totalPages = nextPage.pagination.totalPages ?? null;
      syncPageUrl();
    } catch {
      if (isCurrentListRequest(requestId, listIdentity)) {
        errorMessage = gachaListLoadFailed;
        total = null;
      }
    } finally {
      if (isCurrentListRequest(requestId, listIdentity)) {
        isInitialLoading = false;
        isReloadingFirstPage = false;
        isLoading = false;
      }
    }
  };

  const toggleSortBy = (nextSortBy: GachaListSortBy): void => {
    if (nextSortBy !== sortBy) {
      sortBy = nextSortBy;
      sortOrder = "desc";
    } else {
      sortOrder = sortOrder === "desc" ? "asc" : "desc";
    }

    persistAppliedSort();
    void reloadFirstPage();
  };

  const hasAnyAppliedFilters = (): boolean => ongoingFilter;

  const openFilterDialog = (): void => {
    ongoingFilterDraft = ongoingFilter;
    filterDialog?.showModal();
  };

  const resetFilterDrafts = (): void => {
    ongoingFilterDraft = false;
  };

  const applyFilters = (): void => {
    const hasChanged = ongoingFilterDraft !== ongoingFilter;
    ongoingFilter = ongoingFilterDraft;
    filterDialog?.close();

    if (hasChanged) {
      void reloadFirstPage();
    }
  };

  const activeFilterChips = $derived(
    buildActiveFilterChips([
      { kind: "toggle", group: "ongoing", label: gachaListFilterOngoing, active: ongoingFilter }
    ])
  );
  const filterCount = $derived(
    getActiveFilterCount({
      loading: isInitialLoading || isReloadingFirstPage,
      total,
      items,
      visibleItems,
      hasNext,
      format: (count) => tf("gacha.count", { count })
    })
  );
  // Filters change only once the list has loaded and no request is in flight.
  const isListBusy = $derived(isInitialLoading || isLoading);
  const removeFilterChip = (
    chip: ActiveFilterChip<(typeof activeFilterChips)[number]["group"]>
  ) => {
    if (isListBusy) return;
    switch (chip.group) {
      case "ongoing":
        ongoingFilterDraft = false;
        break;
      default:
        ignoreUnhandledFilterGroup(chip.group);
        return;
    }
    // The draft now holds the remaining filters, so Apply reloads exactly as the dialog does.
    applyFilters();
  };
  const clearAllFilters = (): void => {
    if (isListBusy) return;
    resetFilterDrafts();
    applyFilters();
  };

  const getSortOrderIcon = (targetSortBy: GachaListSortBy): string =>
    sortBy === targetSortBy && sortOrder === "asc" ? "mdi:arrow-up" : "mdi:arrow-down";

  const getSortButtonClass = (targetSortBy: GachaListSortBy): string =>
    sortBy === targetSortBy ? "btn-primary" : "btn-outline border-primary text-primary";
</script>

<svelte:head>
  <title>{createPageTitle(`${gachaListTitle} ${regionLabels[data.region]}`)}</title>
</svelte:head>

<section use:swipeRegion class="content-page-shell gap-5 px-2">
  <PageHeader breadcrumbs={getBreadcrumbItems()} breadcrumbClass="md:max-w-[60%]">
    {#snippet actions()}
      <RegionBadgeSwitch options={getRegionBadgeOptions()} />
    {/snippet}
  </PageHeader>

  <div
    class="archive-card-controls archive-list-toolbar flex gap-3 rounded-2xl border p-3 sm:flex-row sm:items-center sm:justify-between sm:p-3.5"
    data-swipe-region-skip
  >
    <div class="archive-control-group flex items-center gap-2">
      <div class="join">
        <ListToolbarButton
          icon="mdi:clock-start"
          label={gachaListSortByStartAt}
          ariaLabel={`${gachaListSortByStartAt} (${sortBy === "startAt" ? sortOrder : "desc"})`}
          sortIndicatorIcon={sortBy === "startAt" ? getSortOrderIcon("startAt") : undefined}
          class={`join-item ${getSortButtonClass("startAt")}`}
          onclick={() => toggleSortBy("startAt")}
        />

        <ListToolbarButton
          icon="mdi:numeric"
          label={listSortById}
          ariaLabel={`${listSortById} (${sortBy === "id" ? sortOrder : "desc"})`}
          sortIndicatorIcon={sortBy === "id" ? getSortOrderIcon("id") : undefined}
          class={`join-item ${getSortButtonClass("id")}`}
          onclick={() => toggleSortBy("id")}
        />
      </div>
    </div>

    <div class="archive-control-group flex items-center justify-between gap-2 sm:justify-end">
      <ListToolbarButton
        icon="mdi:book-open-page-variant-outline"
        label={tf("listPagingPages", {})}
        pressed={pagesMode}
        class={pagesMode ? "btn-primary" : "btn-outline border-primary text-primary"}
        onclick={paging.toggle}
      />
      <ListToolbarButton
        id="list-filter-button"
        icon="mdi:funnel"
        label={listOpenFilters}
        class={hasAnyAppliedFilters() ? "btn-primary" : "btn-outline border-primary text-primary"}
        onclick={openFilterDialog}
      />
    </div>
  </div>

  <ActiveFilterBar
    countLabel={filterCount.label}
    countPending={filterCount.pending}
    chips={activeFilterChips}
    listLabel={listFiltersTitle}
    disabled={isListBusy}
    removeLabel={(label) => tf("listFilterRemove", { label })}
    {clearAllLabel}
    filterButtonId="list-filter-button"
    onRemove={removeFilterChip}
    onClearAll={clearAllFilters}
  />

  {#if isReloadingFirstPage}
    <div
      class="archive-list-status flex min-h-48 items-center justify-center rounded-2xl border p-8"
    >
      <span class="loading loading-spinner loading-md"></span>
      <span class="ml-3 text-sm opacity-70">{gachaListLoading}</span>
    </div>
  {:else if isInitialLoading}
    <div
      role="status"
      aria-busy="true"
      aria-label={gachaListLoading}
      class="archive-results-field grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
    >
      {#each Array.from({ length: 12 }, (_, index) => index) as index (index)}
        <div
          class="archive-card-skeleton flex flex-col overflow-hidden rounded-2xl border"
          aria-hidden="true"
        >
          <div class="skeleton aspect-488/208 rounded-none"></div>
          <div class="flex flex-col gap-1 p-3">
            <div class={`skeleton h-lh w-12 rounded ${LIST_CARD_ID_CLASS}`}></div>
            <div class="flex h-7 items-center"><div class="skeleton h-4 w-3/4 rounded"></div></div>
            <div class="flex h-5 items-center"><div class="skeleton h-3 w-1/2 rounded"></div></div>
          </div>
        </div>
      {/each}
    </div>
  {:else if items.length === 0 && errorMessage}
    <div class="archive-list-error rounded-2xl border p-3">
      <div class="alert alert-error">{errorMessage}</div>
    </div>
  {:else}
    <div
      bind:this={resultsField}
      class="archive-results-field grid grid-cols-1 items-stretch gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3"
    >
      {#each visibleItems as item (item.id)}
        <GachaListCard
          region={data.region}
          {item}
          {currentGachaLabel}
          {upcomingGachaLabel}
          permanentLabel={gachaPermanentLabel}
          {spoilerContentLabel}
          uiLocale={data.uiLocale}
          {idLabel}
        />
      {/each}
    </div>

    {#if errorMessage}
      <div class="archive-list-error flex items-center justify-center gap-3 rounded-2xl border p-3">
        <div class="alert alert-error max-w-xl flex-1">{errorMessage}</div>
        <button
          type="button"
          class="btn btn-outline btn-sm min-h-12! sm:min-h-11!"
          onclick={() => (pagesMode ? paging.retry(currentPage) : void loadNextPage())}
        >
          {listRetry}
        </button>
      </div>
    {/if}

    {#if pagesMode}
      {#if !errorMessage && (visibleItems.length > 0 || currentPage > 1)}
        <ListPager
          page={currentPage}
          {totalPages}
          {hasNext}
          hrefFor={getPageHref}
          labels={{
            navigation: tf("listPagerLabel", {}),
            previous: tf("listPagerPrevious", {}),
            next: tf("listPagerNext", {}),
            position: (pageNumber, pageCount) =>
              pageCount === null
                ? tf("listPagerPage", { page: pageNumber })
                : tf("listPagerPosition", { page: pageNumber, total: pageCount })
          }}
        />
      {/if}
    {:else if hasNext}
      <div
        bind:this={sentinel}
        class="archive-list-sentinel flex min-h-24 items-center justify-center rounded-2xl py-5"
      >
        {#if isLoading}
          <span class="loading loading-spinner loading-md"></span>
          <span class="ml-3 text-sm opacity-70">{gachaListLoadingMore}</span>
        {:else}
          <span class="text-sm opacity-60">
            {isTouchPointer ? listLoadMoreHintMobile : listLoadMoreHintDesktop}
          </span>
        {/if}
      </div>
    {:else if visibleItems.length > 0}
      <div class="archive-list-end py-3 text-center text-sm">{gachaListEnd}</div>
    {/if}

    {#if visibleItems.length === 0 && !errorMessage}
      <div class="archive-list-empty rounded-2xl border py-12 text-center text-sm">
        {gachaListEmpty}
      </div>
    {/if}
  {/if}
</section>

<dialog bind:this={filterDialog} class="modal" aria-labelledby="list-filters-title">
  <div class="modal-box archive-filter-dialog max-w-xl border">
    <div class="flex items-center justify-between gap-3">
      <h3 id="list-filters-title" class="text-lg font-semibold">{listFiltersTitle}</h3>
      <form method="dialog">
        <button
          type="submit"
          class="btn btn-circle btn-ghost btn-sm min-h-12! w-12!"
          aria-label={closeLabel}
          title={closeLabel}
        >
          <Icon icon="mdi:close" class="size-5" aria-hidden="true" />
        </button>
      </form>
    </div>

    <form
      class="mt-4 grid grid-cols-1 gap-3"
      onsubmit={(event) => {
        event.preventDefault();
        applyFilters();
      }}
    >
      <label
        class="flex min-h-12 items-center justify-between gap-3 rounded-box border border-base-content/20 px-3 py-2"
      >
        <span class="text-sm font-medium">{gachaListFilterOngoing}</span>
        <input type="checkbox" class="toggle toggle-primary" bind:checked={ongoingFilterDraft} />
      </label>

      <div class="modal-action flex-wrap gap-2">
        <button type="button" class="btn btn-outline min-h-12!" onclick={resetFilterDrafts}>
          {listFilterReset}
        </button>
        <button type="submit" class="btn btn-primary min-h-12!">{listFilterApply}</button>
      </div>
    </form>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button type="submit" aria-label={closeLabel}></button>
  </form>
</dialog>
