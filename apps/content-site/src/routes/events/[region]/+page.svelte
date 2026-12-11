<script lang="ts">
  import { browser } from "$app/env";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { SvelteURLSearchParams } from "svelte/reactivity";
  import { getCurrentEventTiming } from "#lib/domain/current-event-stage.js";
  import { orderEventsOngoingFirst } from "#lib/domain/event-list-order.js";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { formatUnitFallbackLabel, UNIT_CODE_ORDER } from "#lib/domain/unit-profile.js";
  import Icon from "@iconify/svelte";
  import EventListCard from "#lib/components/event/EventListCard.svelte";
  import ActiveFilterBar from "#lib/components/shared/ActiveFilterBar.svelte";
  import {
    buildActiveFilterChips,
    getActiveFilterCount,
    ignoreUnhandledFilterGroup,
    withoutValue,
    type ActiveFilterChip
  } from "#lib/components/shared/active-filter-bar.js";
  import ListPager from "#lib/components/shared/ListPager.svelte";
  import ListToolbarButton from "#lib/components/shared/ListToolbarButton.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import { LIST_CARD_ID_CLASS, UnitIconBadge } from "@platform/ui-shell";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import type {
    EventListPage,
    EventListItem as EventListItemType
  } from "#lib/server/event-list.js";
  import type { UnitProfileMap } from "#lib/server/unit-profiles.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { createListPaging } from "#lib/list-paging.svelte.js";
  import { createListReturn } from "#lib/list-return.svelte.js";
  import { untrack } from "svelte";
  import type { PageData } from "./$types";

  type EventListPagePayload = EventListPage;
  type EventListItem = EventListItemType;
  type EventListSortBy = "id" | "startAt";
  type EventListSortOrder = "asc" | "desc";

  let { data }: { data: PageData } = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common", "event", "error"]);
  let currentMessages = $state<Record<string, string>>(getInitialMessages());
  let currentTranslate = $derived(createI18nTranslator(data.uiLocale, currentMessages));
  const tf = $derived(createI18nFormatter(data.uiLocale, currentTranslate));
  let translationRequestId = 0;
  const getInitialI18nText = (key: string, fallback?: string): string =>
    createI18nTranslator(data.uiLocale, getInitialMessages())(key, fallback);
  let items = $state<EventListItem[]>([]);
  let currentPage = $state(1);
  let hasNext = $state(false);
  let total = $state<number | null>(null);
  let totalPages = $state<number | null>(null);
  // Scrolling loads more items into one list; page mode shows one numbered page (?page=N).
  const paging = createListPaging({
    pageHref: (pageNumber) => getPageHref(pageNumber),
    scrollHref: () => getEventListHref(data.region)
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
  let sortBy = $state<EventListSortBy>("startAt");
  let sortOrder = $state<EventListSortOrder>("desc");
  let nameFilter = $state("");
  let eventTypeFilter = $state<string[]>([]);
  let unitFilter = $state<string[]>([]);
  let filterNameDraft = $state("");
  let filterEventTypeDraft = $state<string[]>([]);
  let filterUnitDraft = $state<string[]>([]);
  let filterDialog: HTMLDialogElement | null = $state(null);
  let hasTriedRestorePersistedFilters = $state(false);
  let spoilerContentAppliedState = $state<boolean | null>(null);
  let initialPageRequestId = 0;
  let listRequestId = 0;
  let unitProfilesRequestId = 0;
  let unitProfiles = $state<UnitProfileMap>({});
  let homeLabel = $state(getInitialI18nText("shared.shell.home"));
  let idLabel = $state(getInitialI18nText("idLabel"));
  let closeLabel = $state(getInitialI18nText("shared.action.close"));
  let mixedUnitLabel = $state(getInitialI18nText("shared.game.mixedUnit"));
  let eventListTitle = $state(getInitialI18nText("navigation.events"));
  let eventListEmpty = $state(getInitialI18nText("eventListEmpty"));
  let eventListLoading = $state(getInitialI18nText("eventListLoading"));
  let eventListLoadingMore = $state(getInitialI18nText("eventListLoadingMore"));
  let listLoadMoreHintDesktop = $state(getInitialI18nText("listLoadMoreHintDesktop"));
  let listLoadMoreHintMobile = $state(getInitialI18nText("listLoadMoreHintMobile"));
  let eventListLoadFailed = $state(getInitialI18nText("eventListLoadFailed"));
  let listRetry = $state(getInitialI18nText("shared.action.retry"));
  let eventListEnd = $state(getInitialI18nText("eventListEnd"));
  let eventListCurrentEvent = $state(getInitialI18nText("eventListCurrentEvent"));
  let upcomingEventLabel = $state(getInitialI18nText("eventStatus.upcoming"));
  let listSortById = $state(getInitialI18nText("listSortById"));
  let eventListSortByStartAt = $state(getInitialI18nText("eventListSortByStartAt"));
  let listOpenFilters = $state(getInitialI18nText("listOpenFilters"));
  let listFiltersTitle = $state(getInitialI18nText("listFiltersTitle"));
  let eventListFilterNameLabel = $state(getInitialI18nText("eventListFilterNameLabel"));
  let eventListFilterNamePlaceholder = $state(getInitialI18nText("eventListFilterNamePlaceholder"));
  let eventListFilterEventTypeLabel = $state(getInitialI18nText("eventListFilterEventTypeLabel"));
  let eventListFilterUnitLabel = $state(getInitialI18nText("eventListFilterUnitLabel"));
  let listFilterReset = $state(getInitialI18nText("listFilterReset"));
  let listFilterApply = $state(getInitialI18nText("listFilterApply"));
  let spoilerContentLabel = $state(getInitialI18nText("spoilerContent"));
  let clearAllLabel = $state(getInitialI18nText("listFilterClearAll"));
  const contentDisplaySettings = getContentDisplaySettings();

  const unitFilterValues = [...UNIT_CODE_ORDER, "mixed"] as const;

  const formatUnitLabel = (value: string): string => {
    if (value === "mixed") {
      return mixedUnitLabel;
    }

    return unitProfiles[value] ?? formatUnitFallbackLabel(value);
  };

  // The list API reports mixed-unit events as "none" (or "-"), like the event detail page.
  const getItemUnitLabel = (unit: string | null): string | null => {
    if (!unit) return null;
    const normalizedUnit = unit.trim().toLowerCase();
    return normalizedUnit === "none" || normalizedUnit === "-"
      ? mixedUnitLabel
      : formatUnitLabel(normalizedUnit);
  };

  const marathonFallback = "marathon";
  const cheerfulCarnivalFallback = "cheerful_carnival";
  const worldBloomFallback = "world_bloom";

  const getEventTypeOptions = (): Array<{ value: string; label: string }> => {
    return [
      {
        value: "marathon",
        label: eventTypeLabel("shared.game.eventType.marathon", marathonFallback)
      },

      {
        value: "cheerful_carnival",
        label: eventTypeLabel("shared.game.eventType.cheerfulCarnival", cheerfulCarnivalFallback)
      },
      {
        value: "world_bloom",
        label: eventTypeLabel("shared.game.eventType.worldLink", worldBloomFallback)
      }
    ];
  };

  function eventTypeLabel(key: string, fallback: string): string {
    return currentMessages[key] ?? fallback;
  }

  const getUnitOptions = (): Array<{ value: string; label: string }> => [
    ...unitFilterValues.map((value) => ({ value, label: formatUnitLabel(value) }))
  ];

  const isSpoilerEvent = (item: EventListItem): boolean =>
    getCurrentEventTiming(item.startAt, item.endAt, Date.now()).phase === "upcoming";

  const getCurrentListIdentity = (): string =>
    JSON.stringify({
      region: data.region,
      sortBy,
      sortOrder,
      name: nameFilter,
      eventType: eventTypeFilter,
      unit: unitFilter,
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

  const getEventItemKey = (item: EventListItem): string => `${data.region}:${item.id}`;

  const visibleItems = $derived.by(() => {
    const base = contentDisplaySettings.showSpoilerContent
      ? items
      : items.filter((item) => !isSpoilerEvent(item));

    return contentDisplaySettings.ongoingFirst ? orderEventsOngoingFirst(base, Date.now()) : base;
  });

  const syncDraftFiltersFromCurrent = (): void => {
    filterNameDraft = nameFilter;
    filterEventTypeDraft = [...eventTypeFilter];
    filterUnitDraft = [...unitFilter];
  };

  const hasAnyAppliedFilters = (): boolean =>
    nameFilter.length > 0 || eventTypeFilter.length > 0 || unitFilter.length > 0;

  const hasNonDefaultSort = (): boolean => sortBy !== "startAt" || sortOrder !== "desc";

  const hasExplicitQueryStateInUrl = (): boolean => {
    if (!browser) {
      return false;
    }

    const searchParams = new URLSearchParams(window.location.search);
    return ["sort_by", "sort_order", "name", "event_type", "unit", "spoiler"].some((key) =>
      searchParams.has(key)
    );
  };

  const getFilterStorageKey = (): string => `content-site:event-list-filters:${data.region}`;

  const persistAppliedFilters = (): void => {
    if (!browser) {
      return;
    }

    const payload = {
      sortBy,
      sortOrder,
      name: nameFilter,
      eventType: eventTypeFilter,
      unit: unitFilter
    };

    window.localStorage.setItem(getFilterStorageKey(), JSON.stringify(payload));
  };

  const restorePersistedFilters = (): boolean => {
    if (!browser) {
      return false;
    }

    const raw = window.localStorage.getItem(getFilterStorageKey());
    if (!raw) {
      return false;
    }

    try {
      const parsed = JSON.parse(raw) as {
        sortBy?: unknown;
        sortOrder?: unknown;
        name?: unknown;
        eventType?: unknown;
        unit?: unknown;
      };

      const nextSortBy = parsed.sortBy === "id" ? "id" : "startAt";
      const nextSortOrder = parsed.sortOrder === "asc" ? "asc" : "desc";
      const nextName = typeof parsed.name === "string" ? parsed.name.trim() : "";
      const nextEventType = Array.isArray(parsed.eventType)
        ? parsed.eventType
            .filter((v) => typeof v === "string")
            .map((v: string) => v.trim())
            .filter((v: string) => v.length > 0)
        : [];
      const nextUnit = Array.isArray(parsed.unit)
        ? parsed.unit
            .filter((v) => typeof v === "string")
            .map((v: string) => v.trim())
            .filter((v: string) => v.length > 0)
        : [];

      if (
        nextSortBy === sortBy &&
        nextSortOrder === sortOrder &&
        nextName.length === 0 &&
        nextEventType.length === 0 &&
        nextUnit.length === 0
      ) {
        return false;
      }

      sortBy = nextSortBy;
      sortOrder = nextSortOrder;
      nameFilter = nextName;
      eventTypeFilter = nextEventType;
      unitFilter = nextUnit;
      syncDraftFiltersFromCurrent();
      return true;
    } catch {
      return false;
    }
  };

  type InitialPageResult = {
    page: EventListPagePayload;
    loadFailed: boolean;
  };

  const applyInitialPage = (result: InitialPageResult): void => {
    items = result.page.items;
    currentPage = result.page.pagination.page;
    hasNext = result.page.pagination.hasNext;
    total = result.page.pagination.total;
    totalPages = result.page.pagination.totalPages ?? null;
    errorMessage = result.loadFailed ? getInitialI18nText("eventListLoadFailed") : null;

    // Initialize filter/sort state from server query params once per navigation.
    // Must be here (not in a $effect) to avoid effect_update_depth_exceeded:
    // writing reactive state inside $effect triggers re-run → infinite loop.
    sortBy = data.initialQuery.sortBy;
    sortOrder = data.initialQuery.sortOrder;
    nameFilter = data.initialQuery.name;
    eventTypeFilter = [...data.initialQuery.eventType];
    unitFilter = [...data.initialQuery.unit];
    syncDraftFiltersFromCurrent();

    if (browser && hasExplicitQueryStateInUrl()) {
      persistAppliedFilters();
    }

    isInitialLoading = false;
  };

  type EventListReturnState = {
    items: EventListItem[];
    page: number;
    hasNext: boolean;
    total: number | null;
    totalPages?: number | null;
    sortBy: EventListSortBy;
    sortOrder: EventListSortOrder;
    name: string;
    eventType: string[];
    unit: string[];
  };

  // Coming back through history shows the list as it was left instead of reloading it.
  const listReturn = createListReturn<EventListReturnState>({
    root: () => resultsField,
    spoiler: () => contentDisplaySettings.showSpoilerContent,
    capture: () =>
      isInitialLoading || isReloadingFirstPage || errorMessage
        ? null
        : {
            itemCount: items.length,
            state: {
              items: $state.snapshot(items) as EventListItem[],
              page: currentPage,
              hasNext,
              total,
              totalPages,
              sortBy,
              sortOrder,
              name: nameFilter,
              eventType: [...eventTypeFilter],
              unit: [...unitFilter]
            }
          }
  });

  const applyReturnedList = (restored: EventListReturnState): void => {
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
    nameFilter = restored.name;
    eventTypeFilter = [...restored.eventType];
    unitFilter = [...restored.unit];
    syncDraftFiltersFromCurrent();
    // The kept list already reflects the stored filters and the spoiler setting.
    hasTriedRestorePersistedFilters = true;
    spoilerContentAppliedState = contentDisplaySettings.showSpoilerContent;
  };

  $effect(() => {
    const initialPagePromise = data.initialPage as unknown as Promise<InitialPageResult>;
    const requestId = initialPageRequestId + 1;
    initialPageRequestId = requestId;
    const listRequestIdForInitialPage = beginListRequest();
    const restored = listReturn.take();
    if (restored) {
      untrack(() => applyReturnedList(restored));
      return;
    }
    resetListStateForNavigation();

    initialPagePromise.then((result) => {
      if (requestId !== initialPageRequestId || listRequestIdForInitialPage !== listRequestId) {
        return;
      }

      applyInitialPage(result);
    });
  });

  $effect(() => {
    const requestId = ++unitProfilesRequestId;
    unitProfiles = {};
    const unitProfilesPromise = Promise.resolve(data.unitProfiles as unknown as UnitProfileMap);

    void unitProfilesPromise
      .then((nextUnitProfiles) => {
        if (requestId !== unitProfilesRequestId) return;
        unitProfiles = nextUnitProfiles;
      })
      .catch(() => {
        // Unit labels have a synchronous fallback, so an unavailable profile
        // request must not block the event list or reject the page boundary.
      });
  });

  $effect(() => {
    if (!browser || hasTriedRestorePersistedFilters) {
      return;
    }

    hasTriedRestorePersistedFilters = true;

    if (hasAnyAppliedFilters() || hasNonDefaultSort()) {
      return;
    }

    if (restorePersistedFilters()) {
      persistAppliedFilters();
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
    closeLabel = translate("shared.action.close");
    mixedUnitLabel = translate("shared.game.mixedUnit");
    eventListTitle = translate("navigation.events");
    eventListEmpty = translate("eventListEmpty");
    eventListLoading = translate("eventListLoading");
    eventListLoadingMore = translate("eventListLoadingMore");
    listLoadMoreHintDesktop = translate("listLoadMoreHintDesktop");
    listLoadMoreHintMobile = translate("listLoadMoreHintMobile");
    eventListLoadFailed = translate("eventListLoadFailed");
    listRetry = translate("shared.action.retry");
    eventListEnd = translate("eventListEnd");
    eventListCurrentEvent = translate("eventListCurrentEvent");
    upcomingEventLabel = translate("eventStatus.upcoming");
    listSortById = translate("listSortById");
    eventListSortByStartAt = translate("eventListSortByStartAt");
    listOpenFilters = translate("listOpenFilters");
    listFiltersTitle = translate("listFiltersTitle");
    eventListFilterNameLabel = translate("eventListFilterNameLabel");
    eventListFilterNamePlaceholder = translate("eventListFilterNamePlaceholder");
    eventListFilterEventTypeLabel = translate("eventListFilterEventTypeLabel");
    eventListFilterUnitLabel = translate("eventListFilterUnitLabel");
    listFilterReset = translate("listFilterReset");
    listFilterApply = translate("listFilterApply");
    spoilerContentLabel = translate("spoilerContent");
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

    if (nameFilter) {
      searchParams.set("name", nameFilter);
    }

    eventTypeFilter.forEach((value) => {
      searchParams.append("event_type", value);
    });

    unitFilter.forEach((value) => {
      searchParams.append("unit", value);
    });

    return searchParams;
  };

  const getPageHref = (pageNumber: number): string =>
    `${resolve("/events/[region]", { region: data.region })}?${createListSearchParams(pageNumber).toString()}`;
  const getDataHref = (page: number): string => {
    const searchParams = createListSearchParams(page);
    return `${resolve("/events/[region]/data", { region: data.region })}?${searchParams.toString()}`;
  };

  const syncPageUrl = (): void => {
    if (!browser) {
      return;
    }

    const searchParams = createListSearchParams(currentPage);
    if (!pagesMode) {
      searchParams.delete("page");
    }
    const pathname = resolve("/events/[region]", { region: data.region });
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
      label: eventListTitle
    }
  ];
  const regionDisplayOrder = supportedRegions;
  const getEventListHref = (region: string): string => {
    const searchParams = createListSearchParams(1);
    searchParams.delete("page");
    const query = searchParams.toString();
    const pathname = resolve("/events/[region]", { region });
    return query.length > 0 ? `${pathname}?${query}` : pathname;
  };
  const getRegionBadgeOptions = (): RegionBadgeOption[] =>
    regionDisplayOrder.map((regionOption) =>
      regionOption === data.region
        ? {
            key: regionOption,
            label: regionLabels[regionOption],
            active: true
          }
        : {
            key: regionOption,
            label: regionLabels[regionOption],
            href: getEventListHref(regionOption),
            active: false
          }
    );

  const mergeItems = (
    currentItems: EventListItem[],
    nextItems: EventListItem[]
  ): EventListItem[] => {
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
        throw new Error("Failed to load event list page.");
      }

      const nextPage = (await response.json()) as EventListPagePayload;
      if (!isCurrentListRequest(requestId, listIdentity)) {
        return;
      }

      items = mergeItems(items, nextPage.items);
      currentPage = nextPage.pagination.page;
      hasNext = nextPage.pagination.hasNext;
    } catch {
      if (isCurrentListRequest(requestId, listIdentity)) {
        errorMessage = eventListLoadFailed;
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
        throw new Error("Failed to load first event list page.");
      }

      const nextPage = (await response.json()) as EventListPagePayload;
      if (!isCurrentListRequest(requestId, listIdentity)) {
        return;
      }

      items = nextPage.items;
      currentPage = nextPage.pagination.page;
      hasNext = nextPage.pagination.hasNext;
      total = nextPage.pagination.total;
      totalPages = nextPage.pagination.totalPages ?? null;
      isInitialLoading = false;
      syncPageUrl();
    } catch {
      if (isCurrentListRequest(requestId, listIdentity)) {
        errorMessage = eventListLoadFailed;
        total = null;
      }
    } finally {
      if (isCurrentListRequest(requestId, listIdentity)) {
        isReloadingFirstPage = false;
        isLoading = false;
        isInitialLoading = false;
      }
    }
  };

  const toggleSortBy = (nextSortBy: EventListSortBy): void => {
    if (nextSortBy !== sortBy) {
      sortBy = nextSortBy;
      sortOrder = "desc";
    } else {
      sortOrder = sortOrder === "desc" ? "asc" : "desc";
    }

    persistAppliedFilters();
    void reloadFirstPage();
  };

  const openFilterDialog = (): void => {
    syncDraftFiltersFromCurrent();
    filterDialog?.showModal();
  };

  const resetFilterDrafts = (): void => {
    filterNameDraft = "";
    filterEventTypeDraft = [];
    filterUnitDraft = [];
  };

  const applyFilters = (): void => {
    const nextName = filterNameDraft.trim();
    const nextEventType = filterEventTypeDraft;
    const nextUnit = filterUnitDraft;

    const hasChanged =
      nextName !== nameFilter ||
      nextEventType.length !== eventTypeFilter.length ||
      nextEventType.some((v, i) => v !== eventTypeFilter[i]) ||
      nextUnit.length !== unitFilter.length ||
      nextUnit.some((v, i) => v !== unitFilter[i]);

    nameFilter = nextName;
    eventTypeFilter = nextEventType;
    unitFilter = nextUnit;
    persistAppliedFilters();
    filterDialog?.close();

    if (hasChanged) {
      void reloadFirstPage();
    }
  };

  const activeFilterChips = $derived(
    buildActiveFilterChips([
      { kind: "text", group: "name", label: eventListFilterNameLabel, value: nameFilter },
      {
        kind: "values",
        group: "eventType",
        values: eventTypeFilter,
        label: (value) =>
          getEventTypeOptions().find((option) => option.value === value)?.label ?? value
      },
      {
        kind: "values",
        group: "unit",
        values: unitFilter,
        label: formatUnitLabel,
        icon: (value) =>
          value === "mixed" ? { kind: "icon", icon: "mdi:puzzle" } : { kind: "unit", unit: value }
      }
    ])
  );
  const filterCount = $derived(
    getActiveFilterCount({
      loading: isInitialLoading || isReloadingFirstPage,
      total,
      items,
      visibleItems,
      hasNext,
      format: (count) => tf("event.count", { count })
    })
  );
  // Filters change only once the list has loaded and no request is in flight.
  const isListBusy = $derived(isInitialLoading || isLoading);

  // Removing a chip goes through the same state, storage, and reload as Apply.
  const removeFilterChip = (
    chip: ActiveFilterChip<(typeof activeFilterChips)[number]["group"]>
  ): void => {
    if (isListBusy) return;
    switch (chip.group) {
      case "name":
        nameFilter = "";
        break;
      case "eventType":
        eventTypeFilter = withoutValue(eventTypeFilter, chip.value);
        break;
      case "unit":
        unitFilter = withoutValue(unitFilter, chip.value);
        break;
      default:
        ignoreUnhandledFilterGroup(chip.group);
        return;
    }
    syncDraftFiltersFromCurrent();
    persistAppliedFilters();
    void reloadFirstPage();
  };

  const clearAllFilters = (): void => {
    if (isListBusy) return;
    resetFilterDrafts();
    applyFilters();
  };

  const getSortOrderIcon = (targetSortBy: EventListSortBy): string =>
    sortBy === targetSortBy && sortOrder === "asc" ? "mdi:arrow-up" : "mdi:arrow-down";

  const getSortButtonClass = (targetSortBy: EventListSortBy): string =>
    sortBy === targetSortBy ? "btn-primary" : "btn-outline border-primary text-primary";
</script>

<svelte:head>
  <title>{createPageTitle(`${eventListTitle} ${regionLabels[data.region]}`)}</title>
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
          label={eventListSortByStartAt}
          ariaLabel={`${eventListSortByStartAt} (${sortBy === "startAt" ? sortOrder : "desc"})`}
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
      <span class="ml-3 text-sm opacity-70">{eventListLoading}</span>
    </div>
  {:else if isInitialLoading}
    <div
      role="status"
      aria-busy="true"
      aria-label={eventListLoading}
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
      {#each visibleItems as item (getEventItemKey(item))}
        <EventListCard
          translate={currentTranslate}
          region={data.region}
          {item}
          currentEventLabel={eventListCurrentEvent}
          {upcomingEventLabel}
          unitLabel={getItemUnitLabel(item.unit)}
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
          <span class="ml-3 text-sm opacity-70">{eventListLoadingMore}</span>
        {:else}
          <span class="text-sm opacity-60">
            {isTouchPointer ? listLoadMoreHintMobile : listLoadMoreHintDesktop}
          </span>
        {/if}
      </div>
    {:else if visibleItems.length > 0}
      <div class="archive-list-end py-3 text-center text-sm">{eventListEnd}</div>
    {/if}

    {#if visibleItems.length === 0 && !errorMessage}
      <div class="archive-list-empty rounded-2xl border py-12 text-center text-sm">
        {eventListEmpty}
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

    <div class="mt-4 grid grid-cols-1 gap-3">
      <label class="flex w-full flex-col">
        <span class="mb-1 text-sm font-medium">{eventListFilterNameLabel}</span>
        <input
          type="text"
          class="input min-h-12 w-full"
          bind:value={filterNameDraft}
          placeholder={eventListFilterNamePlaceholder}
        />
      </label>

      <fieldset class="fieldset w-full gap-2">
        <legend class="fieldset-legend text-sm font-medium">{eventListFilterEventTypeLabel}</legend>
        <div class="join flex w-full flex-wrap">
          {#each getEventTypeOptions() as option (option.value)}
            <label
              class={`btn btn-sm join-item min-h-12! ${filterEventTypeDraft.includes(option.value) ? "btn-primary" : "btn-outline border-base-content/20 text-primary"}`}
              title={option.label}
            >
              <input
                type="checkbox"
                class="sr-only"
                checked={filterEventTypeDraft.includes(option.value)}
                onchange={(e) => {
                  if (e.currentTarget.checked) {
                    filterEventTypeDraft = [...filterEventTypeDraft, option.value];
                  } else {
                    filterEventTypeDraft = filterEventTypeDraft.filter((v) => v !== option.value);
                  }
                }}
                aria-label={option.label}
              />
              <span>{option.label}</span>
            </label>
          {/each}
        </div>
      </fieldset>

      <fieldset class="fieldset w-full gap-2">
        <legend class="fieldset-legend text-sm font-medium">{eventListFilterUnitLabel}</legend>
        <div class="join flex w-full flex-wrap">
          {#each getUnitOptions() as option (`unit:${option.value}`)}
            <label
              class={`btn btn-sm join-item size-12! min-h-12! p-0 ${filterUnitDraft.includes(option.value) ? "btn-primary" : "btn-outline border-base-content/20 text-primary"}`}
              title={option.label}
            >
              <input
                type="checkbox"
                class="sr-only"
                checked={filterUnitDraft.includes(option.value)}
                onchange={(e) => {
                  if (e.currentTarget.checked) {
                    filterUnitDraft = [...filterUnitDraft, option.value];
                  } else {
                    filterUnitDraft = filterUnitDraft.filter((v) => v !== option.value);
                  }
                }}
                aria-label={option.label}
              />
              {#if option.value === "mixed"}
                <Icon icon="mdi:puzzle" class="size-5" aria-hidden="true" />
              {:else}
                <UnitIconBadge unit={option.value} variant="sm" fallbackLabel={option.label} />
              {/if}
            </label>
          {/each}
        </div>
      </fieldset>
    </div>

    <div class="modal-action flex-wrap gap-2">
      <button type="button" class="btn btn-outline min-h-12!" onclick={resetFilterDrafts}>
        {listFilterReset}
      </button>
      <button type="button" class="btn btn-primary min-h-12!" onclick={applyFilters}>
        {listFilterApply}
      </button>
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button type="submit" aria-label={closeLabel}></button>
  </form>
</dialog>
