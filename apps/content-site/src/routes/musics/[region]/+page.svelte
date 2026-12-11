<script lang="ts">
  import FilterOnboarding from "#lib/components/FilterOnboarding.svelte";
  import { browser } from "$app/env";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { SvelteURLSearchParams } from "svelte/reactivity";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import { toTimestampMs } from "#lib/time/date-time.js";
  import ActiveFilterBar from "#lib/components/shared/ActiveFilterBar.svelte";
  import {
    buildActiveFilterChips,
    getActiveFilterCount,
    ignoreUnhandledFilterGroup,
    withoutValue,
    type ActiveFilterChip
  } from "#lib/components/shared/active-filter-bar.js";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import ListPager from "#lib/components/shared/ListPager.svelte";
  import ListToolbarButton from "#lib/components/shared/ListToolbarButton.svelte";
  import MusicListCard from "#lib/components/music/MusicListCard.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import { LIST_CARD_ID_CLASS, UnitIconBadge } from "@platform/ui-shell";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import {
    formatUnitFallbackLabel,
    musicTagByUnitCode,
    unitCodeByMusicTag
  } from "#lib/domain/unit-profile.js";
  import type {
    MusicListFilterMeta,
    MusicListPage,
    MusicListItem as MusicListItemType
  } from "#lib/server/music-list.js";
  import type { UnitProfileMap } from "#lib/server/unit-profiles.js";
  import Icon from "@iconify/svelte";
  import { createPageTitle } from "#lib/page-title.js";
  import { createListPaging } from "#lib/list-paging.svelte.js";
  import { createListReturn } from "#lib/list-return.svelte.js";
  import { untrack } from "svelte";
  import {
    MUSIC_LIST_AGENDA_GRID_CLASS,
    MUSIC_LIST_AGENDA_ROW_CLASS,
    MUSIC_LIST_GRID_CLASS
  } from "#lib/styles/music-list.js";
  import type { PageData } from "./$types";

  type MusicListPagePayload = MusicListPage;
  type MusicListItem = MusicListItemType;
  type MusicListSortBy = "publishedAt" | "id";
  type MusicListSortOrder = "asc" | "desc";
  type MusicListViewMode = "grid" | "agenda";
  type MusicMetadataResponse = {
    filterMeta?: MusicListFilterMeta;
    loadFailed?: boolean;
  };
  const createEmptyMusicListFilterMeta = (): MusicListFilterMeta => ({
    categories: [],
    composers: [],
    arrangers: [],
    lyricists: [],
    vocalCharacters: [],
    tags: [],
    difficulties: [],
    levels: []
  });
  type MusicTextFilter = {
    value: string;
    label: string;
    listId: string;
    options: string[];
    placeholder: string;
    set: (value: string) => void;
  };

  let { data }: { data: PageData } = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common", "music", "error"]);
  let currentMessages = $state<Record<string, string>>(getInitialMessages());
  let translationRequestId = 0;
  let initialPageRequestId = 0;
  let listRequestId = 0;
  const getInitialI18nText = (key: string): string =>
    createI18nTranslator(data.uiLocale, getInitialMessages())(key);

  let items = $state<MusicListItem[]>([]);
  let currentPage = $state(1);
  let hasNext = $state(false);
  let total = $state<number | null>(null);
  let totalPages = $state<number | null>(null);
  // Scrolling loads more items into one list; page mode shows one numbered page (?page=N).
  const paging = createListPaging({
    pageHref: (pageNumber) => getPageHref(pageNumber),
    scrollHref: () => getMusicListHref(data.region)
  });
  const pagesMode = $derived(paging.pages);
  let isLoading = $state(false);
  let isInitialLoading = $state(true);
  let isReloading = $state(false);
  let errorMessage = $state<string | null>(null);
  // A not-ready answer is temporary, so it shows as a warning rather than an error.
  let errorIsRegionDataNotReady = $state(false);
  let sentinel: HTMLDivElement | null = $state(null);
  let resultsField: HTMLDivElement | null = $state(null);
  let isLoadMoreHintVisible = $state(false);
  let isTouchPointer = $state(false);
  let lastTouchY = $state<number | null>(null);
  let sortBy = $state<MusicListSortBy>("publishedAt");
  let sortOrder = $state<MusicListSortOrder>("desc");
  let nameFilter = $state("");
  let categoryFilter = $state<string[]>([]);
  let composerFilter = $state("");
  let arrangerFilter = $state("");
  let lyricistFilter = $state("");
  let vocalCharacterFilter = $state<string[]>([]);
  let tagFilter = $state<string[]>([]);
  let hasAppendFilter = $state(false);
  let regionLimitedFilter = $state(false);
  let levelFilter = $state("");
  let spoilerFilter = $state(false);
  let nameDraft = $state("");
  let categoryDraft = $state<string[]>([]);
  let composerDraft = $state("");
  let arrangerDraft = $state("");
  let lyricistDraft = $state("");
  let vocalCharacterDraft = $state<string[]>([]);
  let tagDraft = $state<string[]>([]);
  let hasAppendDraft = $state(false);
  let regionLimitedDraft = $state(false);
  let levelDraft = $state("");
  let viewMode = $state<MusicListViewMode>("grid");
  // The results and their loading placeholder share the view's grid.
  const resultsGridClass = $derived(
    viewMode === "agenda" ? MUSIC_LIST_AGENDA_GRID_CLASS : MUSIC_LIST_GRID_CLASS
  );
  let filterDialog: HTMLDialogElement | null = $state(null);
  let filterOnboarding: { available: () => boolean; start: () => void } | undefined = $state();
  let filterGuideAvailable = $state(false);
  let hasTriedRestoreViewMode = $state(false);
  let spoilerContentAppliedState = $state<boolean | null>(null);
  const contentDisplaySettings = getContentDisplaySettings();
  let filterMeta = $state<MusicListFilterMeta>(createEmptyMusicListFilterMeta());
  let unitProfiles = $state<UnitProfileMap>({});
  let metadataState = $state<"idle" | "loading" | "ready" | "error">("idle");
  let metadataRequestId = 0;
  let unitProfilesRequestId = 0;
  let metadataRequestKey = "";

  let homeLabel = $state(getInitialI18nText("shared.shell.home"));
  let idLabel = $state(getInitialI18nText("idLabel"));
  let closeLabel = $state(getInitialI18nText("shared.action.close"));
  let clearLabel = $state(getInitialI18nText("shared.action.clear"));
  let musicListTitle = $state(getInitialI18nText("navigation.songs"));
  let musicListEmpty = $state(getInitialI18nText("musicListEmpty"));
  let musicListEnd = $state(getInitialI18nText("musicListEnd"));
  let musicListLoading = $state(getInitialI18nText("musicListListLoading"));
  let musicListLoadingMore = $state(getInitialI18nText("musicListLoadingMore"));
  let listLoadMoreHintDesktop = $state(getInitialI18nText("listLoadMoreHintDesktop"));
  let listLoadMoreHintMobile = $state(getInitialI18nText("listLoadMoreHintMobile"));
  let musicListLoadFailed = $state(getInitialI18nText("musicListLoadFailed"));
  let musicListRegionDataNotReady = $state(getInitialI18nText("musicListRegionDataNotReady"));
  let musicListRegionLimitedOnlyLabel = $state(
    getInitialI18nText("musicListRegionLimitedOnlyLabel")
  );
  let musicRegionLimitedLabel = $state(getInitialI18nText("musicRegionLimitedLabel"));
  let musicRegionLimitedHint = $state(getInitialI18nText("musicRegionLimitedHint"));
  let listOpenFilters = $state(getInitialI18nText("listOpenFilters"));
  let listFiltersTitle = $state(getInitialI18nText("listFiltersTitle"));
  let filterGuideLabel = $state(getInitialI18nText("filterGuide.openLabel"));
  let musicListFilterNameLabel = $state(getInitialI18nText("musicListFilterNameLabel"));
  let musicListFilterNamePlaceholder = $state(getInitialI18nText("musicListFilterNamePlaceholder"));
  let musicListFilterCategoryLabel = $state(getInitialI18nText("musicListFilterCategoryLabel"));
  let musicListComposerLabel = $state(getInitialI18nText("musicDetailComposerLabel"));
  let musicListComposerPlaceholder = $state(getInitialI18nText("musicListComposerPlaceholder"));
  let musicListArrangerLabel = $state(getInitialI18nText("musicDetailArrangerLabel"));
  let musicListArrangerPlaceholder = $state(getInitialI18nText("musicListArrangerPlaceholder"));
  let musicListLyricistLabel = $state(getInitialI18nText("musicDetailLyricistLabel"));
  let musicListLyricistPlaceholder = $state(getInitialI18nText("musicListLyricistPlaceholder"));
  let musicListVocalCharacterLabel = $state(getInitialI18nText("musicListVocalCharacterLabel"));
  let musicListTagLabel = $state(getInitialI18nText("musicListVocalUnitTagLabel"));
  let musicListDifficultyLabel = $state(getInitialI18nText("shared.game.difficulty"));
  let musicListHasAppendDifficultyLabel = $state(
    getInitialI18nText("musicListHasAppendDifficultyLabel")
  );
  let musicListLevelLabel = $state(getInitialI18nText("musicListLevelLabel"));
  let musicListLevelPlaceholder = $state(getInitialI18nText("musicListLevelPlaceholder"));
  let listFilterReset = $state(getInitialI18nText("listFilterReset"));
  let listFilterApply = $state(getInitialI18nText("listFilterApply"));
  let listSortById = $state(getInitialI18nText("listSortById"));
  let listSortByReleaseAt = $state(getInitialI18nText("listSortByReleaseAt"));
  let listViewGrid = $state(getInitialI18nText("listViewGrid"));
  let listViewAgenda = $state(getInitialI18nText("listViewAgenda"));
  let musicJacketAltSuffix = $state(getInitialI18nText("musicJacketAltSuffix"));
  let spoilerContentLabel = $state(getInitialI18nText("spoilerContent"));
  let clearAllLabel = $state(getInitialI18nText("listFilterClearAll"));
  const tf = $derived(
    createI18nFormatter(data.uiLocale, createI18nTranslator(data.uiLocale, currentMessages))
  );
  const gameCharacterValues = Array.from({ length: 26 }, (_, index) => String(index + 1));
  const musicTagOptions = [
    "all",
    "vocaloid",
    "theme_park",
    "street",
    "idol",
    "school_refusal",
    "light_music_club",
    "other"
  ] as const;

  const textFilters = $derived.by((): MusicTextFilter[] => [
    {
      value: levelDraft,
      label: musicListLevelLabel,
      listId: "music-levels",
      options: filterMeta.levels,
      placeholder: musicListLevelPlaceholder,
      set: (value: string) => (levelDraft = value)
    },
    {
      value: composerDraft,
      label: musicListComposerLabel,
      listId: "music-composers",
      options: filterMeta.composers,
      placeholder: musicListComposerPlaceholder,
      set: (value: string) => (composerDraft = value)
    },
    {
      value: arrangerDraft,
      label: musicListArrangerLabel,
      listId: "music-arrangers",
      options: filterMeta.arrangers,
      placeholder: musicListArrangerPlaceholder,
      set: (value: string) => (arrangerDraft = value)
    },
    {
      value: lyricistDraft,
      label: musicListLyricistLabel,
      listId: "music-lyricists",
      options: filterMeta.lyricists,
      placeholder: musicListLyricistPlaceholder,
      set: (value: string) => (lyricistDraft = value)
    }
  ]);

  const getCategoryLabel = (category: string): string =>
    createI18nTranslator(data.uiLocale, currentMessages)(`musicListCategory.${category}`, category);
  const getDifficultyLabel = (difficulty: string): string =>
    createI18nTranslator(data.uiLocale, currentMessages)(
      `musicDifficulty.${difficulty}`,
      difficulty
    );
  const formatOptionLabel = (value: string): string =>
    value
      .replaceAll("_", " ")
      .split(" ")
      .map((segment) => segment.slice(0, 1).toUpperCase() + segment.slice(1))
      .join(" ");

  const getMusicTagLabel = (value: string): string =>
    unitCodeByMusicTag[value]
      ? (unitProfiles[unitCodeByMusicTag[value]] ??
        formatUnitFallbackLabel(unitCodeByMusicTag[value]))
      : createI18nTranslator(data.uiLocale, currentMessages)(
          `musicListTag.${value}`,
          formatOptionLabel(value)
        );

  const getFilterButtonClass = (values: string[], value: string): string =>
    values.includes(value) ? "btn-primary" : "btn-outline border-primary text-primary";

  const toggleDraftValue = (values: string[], value: string, checked: boolean): string[] =>
    checked ? [...new Set([...values, value])] : values.filter((entry) => entry !== value);

  const mapLegacyVocalUnitToTag = (value: string): string => musicTagByUnitCode[value] ?? value;

  const isSpoilerMusic = (item: MusicListItem): boolean => {
    const publishedAtMs = toTimestampMs(item.publishedAt);
    return publishedAtMs !== null && publishedAtMs > Date.now();
  };

  const visibleItems = $derived.by(() => {
    if (spoilerFilter) {
      return items;
    }

    return items.filter((item) => !isSpoilerMusic(item));
  });

  const hasFilters = (): boolean =>
    Boolean(
      nameFilter ||
      categoryFilter.length ||
      composerFilter ||
      arrangerFilter ||
      lyricistFilter ||
      vocalCharacterFilter.length ||
      tagFilter.length ||
      hasAppendFilter ||
      regionLimitedFilter ||
      levelFilter
    );

  const syncDrafts = (): void => {
    nameDraft = nameFilter;
    categoryDraft = [...categoryFilter];
    composerDraft = composerFilter;
    arrangerDraft = arrangerFilter;
    lyricistDraft = lyricistFilter;
    vocalCharacterDraft = [...vocalCharacterFilter];
    tagDraft = [...tagFilter];
    hasAppendDraft = hasAppendFilter;
    regionLimitedDraft = regionLimitedFilter;
    levelDraft = levelFilter;
  };

  const getPreferenceKey = (): string => `content-site:music-list-filters:${data.region}`;
  const getViewKey = (): string => "content-site:music-list-view-mode";

  const hasExplicitQueryStateInUrl = (): boolean => {
    if (!browser) {
      return false;
    }

    const searchParams = new URLSearchParams(window.location.search);
    return [
      "sort_by",
      "sort_order",
      "name",
      "category",
      "composer",
      "arranger",
      "lyricist",
      "vocal_character",
      "music_tag",
      "vocal_unit",
      "hasAppend",
      "has_append",
      "difficulty",
      "regionLimited",
      "playLevel",
      "level",
      "spoiler"
    ].some((key) => searchParams.has(key));
  };

  const getCurrentListIdentity = (): string =>
    JSON.stringify({
      region: data.region,
      sortBy,
      sortOrder,
      name: nameFilter,
      category: categoryFilter,
      composer: composerFilter,
      arranger: arrangerFilter,
      lyricist: lyricistFilter,
      vocalCharacter: vocalCharacterFilter,
      tag: tagFilter,
      hasAppend: hasAppendFilter,
      regionLimited: regionLimitedFilter,
      level: levelFilter,
      spoiler: spoilerFilter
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
    isReloading = false;
    errorMessage = null;
    isLoadMoreHintVisible = false;
    lastTouchY = null;
  };

  const restorePersistedFilters = (): boolean => {
    if (!browser) {
      return false;
    }

    const raw = localStorage.getItem(getPreferenceKey());
    if (!raw) {
      return false;
    }

    try {
      const stored = JSON.parse(raw) as Record<string, unknown>;
      sortBy = stored.sortBy === "id" ? "id" : "publishedAt";
      sortOrder = stored.sortOrder === "asc" ? "asc" : "desc";
      nameFilter = typeof stored.name === "string" ? stored.name : "";
      categoryFilter = Array.isArray(stored.categories)
        ? stored.categories.filter((value): value is string => typeof value === "string")
        : [];
      composerFilter = typeof stored.composer === "string" ? stored.composer : "";
      arrangerFilter = typeof stored.arranger === "string" ? stored.arranger : "";
      lyricistFilter = typeof stored.lyricist === "string" ? stored.lyricist : "";
      vocalCharacterFilter = Array.isArray(stored.vocalCharacter)
        ? stored.vocalCharacter.filter((value): value is string => typeof value === "string")
        : typeof stored.vocalCharacter === "string" && stored.vocalCharacter
          ? [stored.vocalCharacter]
          : [];
      const storedTags = Array.isArray(stored.tags)
        ? stored.tags.filter((value): value is string => typeof value === "string")
        : typeof stored.tag === "string" && stored.tag
          ? [stored.tag]
          : [];
      const storedVocalUnitTags = Array.isArray(stored.vocalUnit)
        ? stored.vocalUnit
            .filter((value): value is string => typeof value === "string")
            .map(mapLegacyVocalUnitToTag)
        : typeof stored.vocalUnit === "string" && stored.vocalUnit
          ? [mapLegacyVocalUnitToTag(stored.vocalUnit)]
          : [];
      tagFilter = [...new Set([...storedTags, ...storedVocalUnitTags])];
      hasAppendFilter =
        stored.hasAppend === true ||
        (Array.isArray(stored.difficulty) && stored.difficulty.includes("append")) ||
        stored.difficulty === "append";
      // JP never holds a region-exclusive song, so the filter never applies there.
      regionLimitedFilter = stored.regionLimited === true && data.region !== "jp";
      levelFilter = typeof stored.level === "string" ? stored.level : "";
      syncDrafts();
      return true;
    } catch {
      localStorage.removeItem(getPreferenceKey());
      return false;
    }
  };

  type InitialPageResult = {
    page: MusicListPagePayload;
    loadFailed: boolean;
    regionDataNotReady?: boolean;
  };

  /** The data endpoint answers 503 while the region-exclusive filter cannot run yet. */
  class RegionDataNotReadyError extends Error {}

  const showListError = (regionDataNotReady: boolean): void => {
    errorIsRegionDataNotReady = regionDataNotReady;
    errorMessage = regionDataNotReady ? musicListRegionDataNotReady : musicListLoadFailed;
  };

  const applyInitialPage = (result: InitialPageResult): void => {
    items = result.page.items;
    currentPage = result.page.pagination.page;
    hasNext = result.page.pagination.hasNext;
    total = result.loadFailed ? null : getReportedTotal(result.page);
    totalPages =
      result.loadFailed || result.page.pagination.totalMissing
        ? null
        : result.page.pagination.totalPages;
    if (result.loadFailed) {
      showListError(result.regionDataNotReady === true);
    } else {
      errorMessage = null;
    }

    // Initialize filter/sort state from server query params once per navigation.
    // Must be here (not in a $effect) to avoid effect_update_depth_exceeded:
    // writing reactive state inside $effect triggers re-run → infinite loop.
    sortBy = data.initialQuery.sortBy;
    sortOrder = data.initialQuery.sortOrder;
    nameFilter = data.initialQuery.name;
    categoryFilter = [...data.initialQuery.categories];
    composerFilter = data.initialQuery.composer;
    arrangerFilter = data.initialQuery.arranger;
    lyricistFilter = data.initialQuery.lyricist;
    vocalCharacterFilter = [...data.initialQuery.vocalCharacter];
    tagFilter = [...data.initialQuery.tags];
    hasAppendFilter = data.initialQuery.hasAppend;
    regionLimitedFilter = data.initialQuery.regionLimited;
    levelFilter = data.initialQuery.level;
    spoilerFilter = data.initialQuery.spoiler;
    syncDrafts();

    isInitialLoading = false;

    let needsReload = false;

    if (browser && !hasExplicitQueryStateInUrl() && restorePersistedFilters()) {
      needsReload = true;
    }

    if (browser) {
      const userWantsSpoilers = contentDisplaySettings.showSpoilerContent;
      if (userWantsSpoilers !== spoilerFilter) {
        spoilerFilter = userWantsSpoilers;
        needsReload = true;
      }
      spoilerContentAppliedState = userWantsSpoilers;
    }

    if (needsReload) {
      void reloadFirstPage();
    }
  };

  type MusicListReturnState = {
    items: MusicListItem[];
    page: number;
    hasNext: boolean;
    total: number | null;
    totalPages?: number | null;
    sortBy: MusicListSortBy;
    sortOrder: MusicListSortOrder;
    name: string;
    categories: string[];
    composer: string;
    arranger: string;
    lyricist: string;
    vocalCharacter: string[];
    tags: string[];
    hasAppend: boolean;
    regionLimited: boolean;
    level: string;
    spoiler: boolean;
  };

  // Coming back through history shows the list as it was left instead of reloading it.
  const listReturn = createListReturn<MusicListReturnState>({
    root: () => resultsField,
    spoiler: () => contentDisplaySettings.showSpoilerContent,
    capture: () =>
      isInitialLoading || isReloading || errorMessage
        ? null
        : {
            itemCount: items.length,
            state: {
              items: $state.snapshot(items) as MusicListItem[],
              page: currentPage,
              hasNext,
              total,
              totalPages,
              sortBy,
              sortOrder,
              name: nameFilter,
              categories: [...categoryFilter],
              composer: composerFilter,
              arranger: arrangerFilter,
              lyricist: lyricistFilter,
              vocalCharacter: [...vocalCharacterFilter],
              tags: [...tagFilter],
              hasAppend: hasAppendFilter,
              regionLimited: regionLimitedFilter,
              level: levelFilter,
              spoiler: spoilerFilter
            }
          }
  });

  const applyReturnedList = (restored: MusicListReturnState): void => {
    items = restored.items;
    currentPage = restored.page;
    hasNext = restored.hasNext;
    total = restored.total;
    totalPages = restored.totalPages ?? null;
    isLoading = false;
    isInitialLoading = false;
    isReloading = false;
    errorMessage = null;
    isLoadMoreHintVisible = false;
    lastTouchY = null;
    sortBy = restored.sortBy;
    sortOrder = restored.sortOrder;
    nameFilter = restored.name;
    categoryFilter = [...restored.categories];
    composerFilter = restored.composer;
    arrangerFilter = restored.arranger;
    lyricistFilter = restored.lyricist;
    vocalCharacterFilter = [...restored.vocalCharacter];
    tagFilter = [...restored.tags];
    hasAppendFilter = restored.hasAppend;
    regionLimitedFilter = restored.regionLimited;
    levelFilter = restored.level;
    spoilerFilter = restored.spoiler;
    spoilerContentAppliedState = restored.spoiler;
    syncDrafts();
  };

  $effect(() => {
    const initialPagePromise = data.initialPage as unknown as Promise<InitialPageResult>;
    const requestId = initialPageRequestId + 1;
    initialPageRequestId = requestId;
    const listRequestIdForInitialPage = beginListRequest();
    metadataRequestId += 1;
    metadataRequestKey = "";
    metadataState = "idle";
    filterMeta = createEmptyMusicListFilterMeta();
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
        // request must not block the filter dialog or reject the page boundary.
      });
  });

  $effect(() => {
    const requestId = ++translationRequestId;
    const messagesOrPromise = data.i18nMessages;
    void refreshTranslations(data.uiLocale, messagesOrPromise, requestId);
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

      void loadMore();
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
    if (!browser || hasTriedRestoreViewMode) {
      return;
    }

    hasTriedRestoreViewMode = true;
    const storedView = localStorage.getItem(getViewKey());
    if (storedView === "grid" || storedView === "agenda") {
      viewMode = storedView;
    }
  });

  $effect(() => {
    if (!browser) {
      return;
    }

    const showSpoilerContent = contentDisplaySettings.showSpoilerContent;
    const isInitialSpoilerState = spoilerContentAppliedState === null;
    if (isInitialSpoilerState) {
      return;
    }

    if (spoilerContentAppliedState === showSpoilerContent) {
      return;
    }

    spoilerContentAppliedState = showSpoilerContent;
    spoilerFilter = showSpoilerContent;
    void reloadFirstPage();
  });

  const applyTranslations = (translate: (key: string) => string): void => {
    homeLabel = translate("shared.shell.home");
    idLabel = translate("idLabel");
    closeLabel = translate("shared.action.close");
    clearLabel = translate("shared.action.clear");
    musicListTitle = translate("navigation.songs");
    musicListEmpty = translate("musicListEmpty");
    musicListEnd = translate("musicListEnd");
    musicListLoading = translate("musicListListLoading");
    musicListLoadingMore = translate("musicListLoadingMore");
    listLoadMoreHintDesktop = translate("listLoadMoreHintDesktop");
    listLoadMoreHintMobile = translate("listLoadMoreHintMobile");
    musicListLoadFailed = translate("musicListLoadFailed");
    musicListRegionDataNotReady = translate("musicListRegionDataNotReady");
    musicListRegionLimitedOnlyLabel = translate("musicListRegionLimitedOnlyLabel");
    musicRegionLimitedLabel = translate("musicRegionLimitedLabel");
    musicRegionLimitedHint = translate("musicRegionLimitedHint");
    listOpenFilters = translate("listOpenFilters");
    listFiltersTitle = translate("listFiltersTitle");
    filterGuideLabel = translate("filterGuide.openLabel");
    musicListFilterNameLabel = translate("musicListFilterNameLabel");
    musicListFilterNamePlaceholder = translate("musicListFilterNamePlaceholder");
    musicListFilterCategoryLabel = translate("musicListFilterCategoryLabel");
    musicListComposerLabel = translate("musicDetailComposerLabel");
    musicListComposerPlaceholder = translate("musicListComposerPlaceholder");
    musicListArrangerLabel = translate("musicDetailArrangerLabel");
    musicListArrangerPlaceholder = translate("musicListArrangerPlaceholder");
    musicListLyricistLabel = translate("musicDetailLyricistLabel");
    musicListLyricistPlaceholder = translate("musicListLyricistPlaceholder");
    musicListVocalCharacterLabel = translate("musicListVocalCharacterLabel");
    musicListTagLabel = translate("musicListVocalUnitTagLabel");
    musicListDifficultyLabel = translate("shared.game.difficulty");
    musicListHasAppendDifficultyLabel = translate("musicListHasAppendDifficultyLabel");
    musicListLevelLabel = translate("musicListLevelLabel");
    musicListLevelPlaceholder = translate("musicListLevelPlaceholder");
    listFilterReset = translate("listFilterReset");
    listFilterApply = translate("listFilterApply");
    listSortById = translate("listSortById");
    listSortByReleaseAt = translate("listSortByReleaseAt");
    listViewGrid = translate("listViewGrid");
    listViewAgenda = translate("listViewAgenda");
    musicJacketAltSuffix = translate("musicJacketAltSuffix");
    spoilerContentLabel = translate("spoilerContent");
    clearAllLabel = translate("listFilterClearAll");
  };

  const refreshTranslations = async (
    locale: string,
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
    const resolvedLocale = locale;
    currentMessages = messages;
    applyTranslations(createI18nTranslator(resolvedLocale, messages));
  };

  const createSearchParams = (page: number): SvelteURLSearchParams => {
    const params = new SvelteURLSearchParams();
    params.set("page", String(page));
    params.set("sort_by", sortBy);
    params.set("sort_order", sortOrder);
    params.set("spoiler", String(spoilerFilter));
    if (nameFilter) params.set("name", nameFilter);
    categoryFilter.forEach((value) => params.append("category", value));
    if (composerFilter) params.set("composer", composerFilter);
    if (arrangerFilter) params.set("arranger", arrangerFilter);
    if (lyricistFilter) params.set("lyricist", lyricistFilter);
    vocalCharacterFilter.forEach((value) => params.append("vocal_character", value));
    tagFilter.forEach((value) => params.append("music_tag", value));
    if (hasAppendFilter) params.set("hasAppend", "true");
    if (regionLimitedFilter) params.set("regionLimited", "true");
    if (levelFilter) params.set("playLevel", levelFilter);
    return params;
  };

  const persistFilters = (): void => {
    if (!browser) return;
    localStorage.setItem(
      getPreferenceKey(),
      JSON.stringify({
        sortBy,
        sortOrder,
        name: nameFilter,
        categories: categoryFilter,
        composer: composerFilter,
        arranger: arrangerFilter,
        lyricist: lyricistFilter,
        vocalCharacter: vocalCharacterFilter,
        tags: tagFilter,
        hasAppend: hasAppendFilter,
        regionLimited: regionLimitedFilter,
        level: levelFilter
      })
    );
  };

  const syncUrl = (): void => {
    if (!browser) return;
    const params = createSearchParams(currentPage);
    if (!pagesMode) params.delete("page");
    goto(`${resolve("/musics/[region]", { region: data.region })}?${params}`, {
      shallow: true,
      replace: true
    });
  };

  const getPageHref = (pageNumber: number): string =>
    `${resolve("/musics/[region]", { region: data.region })}?${createSearchParams(pageNumber).toString()}`;

  const fetchPage = async (page: number): Promise<MusicListPagePayload> => {
    const params = createSearchParams(page);
    const response = await fetch(
      `${resolve("/musics/[region]/data", { region: data.region })}?${params}`
    );
    if (response.status === 503) {
      // Only the endpoint's own not-ready answer is temporary; any other 503 is a failure.
      const payload = (await response.json().catch(() => null)) as { code?: unknown } | null;
      if (payload?.code === "REGION_DATA_NOT_READY") {
        throw new RegionDataNotReadyError();
      }
    }
    if (!response.ok) {
      throw new Error("Failed to load music list.");
    }
    return (await response.json()) as MusicListPagePayload;
  };

  const reloadFirstPage = async (): Promise<void> => {
    if (isLoading) return;
    const requestId = beginListRequest();
    const listIdentity = getCurrentListIdentity();
    isLoading = true;
    isReloading = true;
    errorMessage = null;
    isLoadMoreHintVisible = false;
    try {
      const nextPage = await fetchPage(1);
      if (!isCurrentListRequest(requestId, listIdentity)) {
        return;
      }

      items = nextPage.items;
      currentPage = 1;
      hasNext = nextPage.pagination.hasNext;
      total = getReportedTotal(nextPage);
      totalPages = nextPage.pagination.totalMissing ? null : nextPage.pagination.totalPages;
      persistFilters();
      syncUrl();
    } catch (error) {
      if (isCurrentListRequest(requestId, listIdentity)) {
        showListError(error instanceof RegionDataNotReadyError);
        total = null;
      }
    } finally {
      if (isCurrentListRequest(requestId, listIdentity)) {
        isLoading = false;
        isReloading = false;
      }
    }
  };

  // Without a total from the API, `pagination.total` only counts the first page.
  const getReportedTotal = (page: MusicListPagePayload): number | null =>
    page.pagination.totalMissing ? null : page.pagination.total;

  const mergeItems = (
    currentItems: MusicListItem[],
    nextItems: MusicListItem[]
  ): MusicListItem[] => {
    const existingIds = new Set(currentItems.map((item) => item.id));
    return [...currentItems, ...nextItems.filter((item) => !existingIds.has(item.id))];
  };

  const loadMore = async (): Promise<void> => {
    if (isLoading || !hasNext) return;
    const requestId = beginListRequest();
    const listIdentity = getCurrentListIdentity();
    isLoading = true;
    isLoadMoreHintVisible = false;
    errorMessage = null;
    try {
      const nextPage = await fetchPage(currentPage + 1);
      if (!isCurrentListRequest(requestId, listIdentity)) {
        return;
      }

      items = mergeItems(items, nextPage.items);
      currentPage = nextPage.pagination.page;
      hasNext = nextPage.pagination.hasNext;
    } catch (error) {
      if (isCurrentListRequest(requestId, listIdentity)) {
        showListError(error instanceof RegionDataNotReadyError);
      }
    } finally {
      if (isCurrentListRequest(requestId, listIdentity)) {
        isLoading = false;
      }
    }
  };

  const toggleSort = (next: MusicListSortBy): void => {
    if (sortBy === next) {
      sortOrder = sortOrder === "desc" ? "asc" : "desc";
    } else {
      sortBy = next;
      sortOrder = "desc";
    }
    void reloadFirstPage();
  };

  const setViewMode = (next: MusicListViewMode): void => {
    viewMode = next;
    if (browser) localStorage.setItem(getViewKey(), next);
  };

  const isMusicListFilterMeta = (value: unknown): value is MusicListFilterMeta => {
    if (value === null || typeof value !== "object") {
      return false;
    }

    const record = value as Record<string, unknown>;
    return [
      "categories",
      "composers",
      "arrangers",
      "lyricists",
      "vocalCharacters",
      "tags",
      "difficulties",
      "levels"
    ].every(
      (key) =>
        Array.isArray(record[key]) &&
        record[key].every((entry: unknown) => typeof entry === "string")
    );
  };

  const getMetadataRequestKey = (): string => {
    const params = createSearchParams(1);
    return `${data.region}?${params.toString()}`;
  };

  const loadFilterMetadata = (): void => {
    const requestKey = getMetadataRequestKey();
    if (metadataRequestKey === requestKey && metadataState !== "error") {
      return;
    }

    metadataRequestKey = requestKey;
    const requestId = ++metadataRequestId;
    const params = createSearchParams(1);
    metadataState = "loading";
    filterMeta = createEmptyMusicListFilterMeta();

    void fetch(
      `${resolve("/musics/[region]/metadata", { region: data.region })}?${params.toString()}`
    )
      .then(async (response) => {
        const payload = (await response.json()) as MusicMetadataResponse;

        if (
          !response.ok ||
          payload.loadFailed ||
          !payload.filterMeta ||
          !isMusicListFilterMeta(payload.filterMeta)
        ) {
          throw new Error("Failed to load music filter metadata.");
        }

        return payload.filterMeta;
      })
      .then((nextFilterMeta) => {
        if (requestId !== metadataRequestId || requestKey !== getMetadataRequestKey()) {
          return;
        }

        filterMeta = nextFilterMeta;
        metadataState = "ready";
      })
      .catch(() => {
        if (requestId === metadataRequestId && requestKey === getMetadataRequestKey()) {
          metadataState = "error";
        }
      });
  };

  const openFilters = (): void => {
    syncDrafts();
    loadFilterMetadata();
    filterGuideAvailable = filterOnboarding?.available() ?? false;
    filterDialog?.showModal();
  };

  const resetDrafts = (): void => {
    nameDraft = "";
    categoryDraft = [];
    composerDraft = "";
    arrangerDraft = "";
    lyricistDraft = "";
    vocalCharacterDraft = [];
    tagDraft = [];
    hasAppendDraft = false;
    regionLimitedDraft = false;
    levelDraft = "";
  };

  const applyFilters = (): void => {
    nameFilter = nameDraft.trim();
    categoryFilter = [...categoryDraft];
    composerFilter = composerDraft.trim();
    arrangerFilter = arrangerDraft.trim();
    lyricistFilter = lyricistDraft.trim();
    vocalCharacterFilter = [...vocalCharacterDraft];
    tagFilter = [...tagDraft];
    hasAppendFilter = hasAppendDraft;
    regionLimitedFilter = regionLimitedDraft;
    levelFilter = levelDraft.trim();
    filterDialog?.close();
    void reloadFirstPage();
  };

  const activeFilterChips = $derived(
    buildActiveFilterChips([
      { kind: "text", group: "name", label: musicListFilterNameLabel, value: nameFilter },
      { kind: "values", group: "category", values: categoryFilter, label: getCategoryLabel },
      {
        kind: "values",
        group: "tag",
        values: tagFilter,
        label: getMusicTagLabel,
        icon: (value) =>
          unitCodeByMusicTag[value]
            ? { kind: "unit", unit: unitCodeByMusicTag[value] }
            : { kind: "icon", icon: "mdi:dots-horizontal-circle-outline" }
      },
      {
        kind: "values",
        group: "vocalCharacter",
        values: vocalCharacterFilter,
        // The page has no character names; the avatar identifies the character.
        label: (value) => `${musicListVocalCharacterLabel}: ${value}`,
        icon: (value) => ({ kind: "character", characterId: value })
      },
      {
        kind: "toggle",
        group: "hasAppend",
        label: musicListHasAppendDifficultyLabel,
        active: hasAppendFilter
      },
      {
        kind: "toggle",
        group: "regionLimited",
        label: musicRegionLimitedLabel,
        active: regionLimitedFilter
      },
      { kind: "text", group: "level", label: musicListLevelLabel, value: levelFilter },
      { kind: "text", group: "composer", label: musicListComposerLabel, value: composerFilter },
      { kind: "text", group: "arranger", label: musicListArrangerLabel, value: arrangerFilter },
      { kind: "text", group: "lyricist", label: musicListLyricistLabel, value: lyricistFilter }
    ])
  );
  const filterCount = $derived(
    getActiveFilterCount({
      loading: isInitialLoading || isReloading,
      total,
      items,
      visibleItems,
      hasNext,
      format: (count) => tf("music.count", { count })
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
      case "category":
        categoryFilter = withoutValue(categoryFilter, chip.value);
        break;
      case "tag":
        tagFilter = withoutValue(tagFilter, chip.value);
        break;
      case "vocalCharacter":
        vocalCharacterFilter = withoutValue(vocalCharacterFilter, chip.value);
        break;
      case "hasAppend":
        hasAppendFilter = false;
        break;
      case "regionLimited":
        regionLimitedFilter = false;
        break;
      case "level":
        levelFilter = "";
        break;
      case "composer":
        composerFilter = "";
        break;
      case "arranger":
        arrangerFilter = "";
        break;
      case "lyricist":
        lyricistFilter = "";
        break;
      default:
        ignoreUnhandledFilterGroup(chip.group);
        return;
    }
    syncDrafts();
    void reloadFirstPage();
  };

  const clearAllFilters = (): void => {
    if (isListBusy) return;
    resetDrafts();
    applyFilters();
  };

  const getMusicListHref = (region: string): string => {
    const params = createSearchParams(1);
    params.delete("page");
    const query = params.toString();
    const pathname = resolve("/musics/[region]", { region });
    return query ? `${pathname}?${query}` : pathname;
  };

  const getRegionOptions = (): RegionBadgeOption[] =>
    supportedRegions.map((region) =>
      region === data.region
        ? {
            key: region,
            label: regionLabels[region],
            active: true
          }
        : {
            key: region,
            label: regionLabels[region],
            href: getMusicListHref(region),
            active: false
          }
    );

  const toggleCategory = (value: string, checked: boolean): void => {
    categoryDraft = checked
      ? [...categoryDraft, value]
      : categoryDraft.filter((category) => category !== value);
  };

  const toggleMusicTag = (value: string, checked: boolean): void => {
    if (value === "all") {
      if (checked) {
        tagDraft = [];
      }
      return;
    }

    tagDraft = checked
      ? [...new Set([...tagDraft, value])]
      : tagDraft.filter((entry) => entry !== value);
  };
</script>

<svelte:head>
  <title>{createPageTitle(`${musicListTitle} ${regionLabels[data.region]}`)}</title>
</svelte:head>

<section use:swipeRegion class="content-page-shell gap-5 px-2">
  <PageHeader breadcrumbs={[{ label: homeLabel, href: resolve("/") }, { label: musicListTitle }]}>
    {#snippet actions()}<RegionBadgeSwitch options={getRegionOptions()} />{/snippet}
  </PageHeader>

  <div
    class="archive-card-controls archive-list-toolbar flex gap-3 rounded-2xl border p-3 sm:flex-row sm:items-center sm:justify-between sm:p-3.5"
    data-swipe-region-skip
  >
    <div class="archive-control-group flex items-center gap-2">
      <div class="join">
        {#each [{ value: "publishedAt", icon: "mdi:clock-outline", label: listSortByReleaseAt }, { value: "id", icon: "mdi:numeric", label: listSortById }] as option (option.value)}
          <ListToolbarButton
            icon={option.icon}
            label={option.label}
            ariaLabel={`${option.label} (${sortBy === option.value ? sortOrder : "desc"})`}
            sortIndicatorIcon={sortBy === option.value
              ? sortOrder === "asc"
                ? "mdi:arrow-up"
                : "mdi:arrow-down"
              : undefined}
            class={`join-item ${sortBy === option.value ? "btn-primary" : "btn-outline border-primary text-primary"}`}
            onclick={() => toggleSort(option.value as MusicListSortBy)}
          />
        {/each}
      </div>
    </div>
    <div class="archive-control-group flex items-center justify-between gap-2 sm:justify-end">
      <div class="flex gap-2">
        <div class="join">
          <ListToolbarButton
            icon="mdi:view-grid-outline"
            label={listViewGrid}
            class={`join-item ${viewMode === "grid" ? "btn-primary" : "btn-outline border-primary text-primary"}`}
            onclick={() => setViewMode("grid")}
          />
          <ListToolbarButton
            icon="mdi:view-agenda-outline"
            label={listViewAgenda}
            class={`join-item ${viewMode === "agenda" ? "btn-primary" : "btn-outline border-primary text-primary"}`}
            onclick={() => setViewMode("agenda")}
          />
        </div>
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
          class={hasFilters() ? "btn-primary" : "btn-outline border-primary text-primary"}
          onclick={openFilters}
        />
      </div>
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

  {#if isInitialLoading || isReloading}
    <div
      role="status"
      aria-busy="true"
      aria-label={musicListLoading}
      class={`archive-results-field ${resultsGridClass}`}
    >
      {#each Array.from({ length: 12 }, (_, index) => index) as index (index)}
        <div class="archive-card-skeleton overflow-hidden rounded-2xl border" aria-hidden="true">
          {#if viewMode === "agenda"}
            <!-- Agenda row: the square jacket beside the title, composer, meta, and levels. -->
            <div class={MUSIC_LIST_AGENDA_ROW_CLASS}>
              <div class="skeleton aspect-square rounded-xl"></div>
              <div class="flex min-w-0 flex-col gap-1.5">
                <div class="skeleton h-5 w-3/4 rounded"></div>
                <div class="skeleton h-4 w-1/2 rounded"></div>
                <div class="skeleton h-3 w-2/3 rounded"></div>
                <div class="skeleton h-5 w-4/5 rounded-md"></div>
              </div>
            </div>
          {:else}
            <div class="skeleton aspect-square w-full rounded-none"></div>
            <div class="flex flex-col gap-2 p-2.5 sm:p-3">
              <div class={`skeleton h-lh w-10 rounded ${LIST_CARD_ID_CLASS}`}></div>
              <div class="skeleton h-4 w-3/4 rounded"></div>
              <div class="skeleton h-3 w-1/2 rounded"></div>
              <div class="skeleton h-5 w-4/5 rounded-md"></div>
            </div>
          {/if}
        </div>
      {/each}
    </div>
  {:else if items.length === 0 && errorMessage}
    <div class="archive-list-error rounded-2xl border p-3">
      <div class={`alert ${errorIsRegionDataNotReady ? "alert-warning" : "alert-error"}`}>
        {errorMessage}
      </div>
    </div>
  {:else}
    <div bind:this={resultsField} class={`archive-results-field ${resultsGridClass}`}>
      {#each visibleItems as item (item.id)}
        <MusicListCard
          href={resolve("/music/[region]/[id]", { region: data.region, id: item.id })}
          region={data.region}
          {item}
          {viewMode}
          uiLocale={data.uiLocale}
          {idLabel}
          jacketAltSuffix={musicJacketAltSuffix}
          {spoilerContentLabel}
          regionLimitedLabel={musicRegionLimitedLabel}
          regionLimitedHint={musicRegionLimitedHint}
          {getCategoryLabel}
          getTagLabel={getMusicTagLabel}
          {getDifficultyLabel}
        />
      {/each}
    </div>
    {#if visibleItems.length === 0 && !errorMessage}
      <p class="archive-list-empty rounded-2xl border py-12 text-center text-sm">
        {musicListEmpty}
      </p>
    {/if}
    {#if errorMessage}
      <div class="archive-list-error rounded-2xl border p-3">
        <div class={`alert ${errorIsRegionDataNotReady ? "alert-warning" : "alert-error"}`}>
          {errorMessage}
        </div>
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
          <span class="ml-3 text-sm opacity-70">{musicListLoadingMore}</span>
        {:else}
          <span class="text-sm opacity-60">
            {isTouchPointer ? listLoadMoreHintMobile : listLoadMoreHintDesktop}
          </span>
        {/if}
      </div>
    {:else if visibleItems.length > 0}
      <p class="archive-list-end py-3 text-center text-sm">{musicListEnd}</p>
    {/if}
  {/if}
</section>

<dialog bind:this={filterDialog} class="modal" aria-labelledby="list-filters-title">
  <div class="modal-box archive-filter-dialog max-w-xl border">
    <div class="flex items-center justify-between gap-3">
      <h3 id="list-filters-title" class="text-lg font-semibold">{listFiltersTitle}</h3>
      <div class="flex shrink-0 items-center gap-1">
        <button
          type="button"
          class="btn btn-ghost btn-sm min-h-12! px-3"
          hidden={!filterGuideAvailable}
          onclick={() => filterOnboarding?.start()}
        >
          <Icon icon="mdi:help-circle-outline" class="size-5" aria-hidden="true" />
          {filterGuideLabel}
        </button>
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
    </div>
    <div class="mt-4 grid gap-3">
      <label class="flex flex-col" data-filter-guide="name">
        <span class="mb-1 text-sm font-medium">{musicListFilterNameLabel}</span>
        <div class="relative">
          <input
            class="input min-h-12 w-full pr-10"
            bind:value={nameDraft}
            placeholder={musicListFilterNamePlaceholder}
          />
          {#if nameDraft}
            <button
              type="button"
              class="btn btn-circle btn-ghost btn-xs absolute top-1/2 right-1 size-12! min-h-12! -translate-y-1/2"
              title={`${clearLabel}: ${musicListFilterNameLabel}`}
              aria-label={`${clearLabel}: ${musicListFilterNameLabel}`}
              onclick={() => (nameDraft = "")}
              ><Icon icon="mdi:close-circle-outline" class="size-5" /></button
            >
          {/if}
        </div>
      </label>
      <fieldset class="fieldset gap-2" data-filter-guide="category">
        <legend class="fieldset-legend text-sm font-medium">{musicListFilterCategoryLabel}</legend>
        <div class="flex flex-wrap gap-1.5">
          {#if metadataState === "loading"}
            <div class="alert alert-info py-2 text-sm">
              <span class="loading loading-spinner loading-sm"></span>
              <span>{musicListLoading}</span>
            </div>
          {:else if metadataState === "error"}
            <div class="alert alert-error py-2 text-sm">{musicListLoadFailed}</div>
          {:else}
            {#each filterMeta.categories as category (category)}
              <label
                class={`btn btn-sm min-h-12! ${categoryDraft.includes(category) ? "btn-primary" : "btn-outline border-primary text-primary"}`}
              >
                <input
                  class="sr-only"
                  type="checkbox"
                  checked={categoryDraft.includes(category)}
                  onchange={(event) => toggleCategory(category, event.currentTarget.checked)}
                />
                {getCategoryLabel(category)}
              </label>
            {/each}
          {/if}
        </div>
      </fieldset>
      <fieldset class="fieldset gap-2" data-filter-guide="tags">
        <legend class="fieldset-legend text-sm font-medium">{musicListTagLabel}</legend>
        <div class="join flex w-full flex-wrap">
          {#each musicTagOptions as tag (`music-tag:${tag}`)}
            {@const unitCode = unitCodeByMusicTag[tag]}
            <label
              class={`btn btn-sm join-item size-12! min-h-12! p-0 ${
                tag === "all"
                  ? tagDraft.length === 0
                    ? "btn-primary"
                    : "btn-outline border-primary text-primary"
                  : getFilterButtonClass(tagDraft, tag)
              }`}
              title={getMusicTagLabel(tag)}
            >
              <input
                class="sr-only"
                type="checkbox"
                checked={tag === "all" ? tagDraft.length === 0 : tagDraft.includes(tag)}
                onchange={(event) => toggleMusicTag(tag, event.currentTarget.checked)}
                aria-label={getMusicTagLabel(tag)}
              />
              {#if tag === "all"}
                <Icon icon="mdi:apps" class="size-6" aria-hidden="true" />
              {:else if unitCode}
                <UnitIconBadge unit={unitCode} variant="sm" fallbackLabel={getMusicTagLabel(tag)} />
              {:else}
                <Icon icon="mdi:dots-horizontal-circle-outline" class="size-6" aria-hidden="true" />
              {/if}
            </label>
          {/each}
        </div>
      </fieldset>
      <fieldset class="fieldset gap-2" data-filter-guide="vocals">
        <legend class="fieldset-legend text-sm font-medium">{musicListVocalCharacterLabel}</legend>
        <div class="flex flex-wrap gap-1.5">
          {#each gameCharacterValues as character (character)}
            <label
              class={`btn btn-sm size-12! min-h-12! p-0 ${getFilterButtonClass(vocalCharacterDraft, character)}`}
              title={character}
            >
              <input
                class="sr-only"
                type="checkbox"
                checked={vocalCharacterDraft.includes(character)}
                onchange={(event) => {
                  vocalCharacterDraft = toggleDraftValue(
                    vocalCharacterDraft,
                    character,
                    event.currentTarget.checked
                  );
                }}
                aria-label={character}
              />
              <CharacterAvatar
                src={getLocalCharacterThumbnailAssetURL(character)}
                label={character}
                characterId={character}
                variant="xs"
                decorative
              />
            </label>
          {/each}
        </div>
      </fieldset>
      <fieldset class="fieldset gap-2" data-filter-guide="charts">
        <legend class="fieldset-legend text-sm font-medium">{musicListDifficultyLabel}</legend>
        <label
          class="flex min-h-10 items-center justify-between gap-3 rounded-box border border-base-content/20 px-3 py-2"
        >
          <span class="text-sm">{musicListHasAppendDifficultyLabel}</span>
          <input
            type="checkbox"
            class="toggle toggle-primary"
            checked={hasAppendDraft}
            onchange={(event) => (hasAppendDraft = event.currentTarget.checked)}
          />
        </label>
      </fieldset>
      {#if data.region !== "jp"}
        <!-- my-1 matches the block padding of the fieldsets around it. -->
        <label
          class="my-1 flex min-h-10 items-center justify-between gap-3 rounded-box border border-base-content/20 px-3 py-2"
        >
          <span class="text-sm">{musicListRegionLimitedOnlyLabel}</span>
          <input
            type="checkbox"
            class="toggle toggle-primary"
            checked={regionLimitedDraft}
            onchange={(event) => (regionLimitedDraft = event.currentTarget.checked)}
          />
        </label>
      {/if}
      {#snippet textFilterField(filter: MusicTextFilter)}
        <label
          class="flex flex-col"
          data-filter-guide={filter.listId === "music-levels" ? "level" : undefined}
        >
          <span class="mb-1 text-sm font-medium">{filter.label}</span>
          <div class="relative">
            <input
              type="text"
              class="input min-h-12 w-full pr-10"
              list={filter.listId}
              autocomplete="off"
              value={filter.value}
              placeholder={filter.placeholder}
              oninput={(event) => filter.set(event.currentTarget.value)}
            />
            <datalist id={filter.listId}>
              {#each filter.options as option (option)}
                <option value={option}>{option}</option>
              {/each}
            </datalist>
            {#if filter.value}
              <button
                type="button"
                class="btn btn-circle btn-ghost btn-xs absolute top-1/2 right-1 size-12! min-h-12! -translate-y-1/2"
                title={`${clearLabel}: ${filter.label}`}
                aria-label={`${clearLabel}: ${filter.label}`}
                onclick={() => filter.set("")}
              >
                <Icon icon="mdi:close-circle-outline" class="size-5" />
              </button>
            {/if}
          </div>
        </label>
      {/snippet}
      {#each textFilters.filter((filter) => filter.listId === "music-levels") as filter (filter.label)}
        {@render textFilterField(filter)}
      {/each}
      <fieldset
        class="grid min-w-0 gap-3"
        aria-label={createI18nTranslator(
          data.uiLocale,
          currentMessages
        )("filterGuide.steps.credits.title")}
        data-filter-guide="credits"
      >
        {#each textFilters.filter((filter) => filter.listId !== "music-levels") as filter (filter.label)}
          {@render textFilterField(filter)}
        {/each}
      </fieldset>
    </div>
    <div class="modal-action" data-filter-guide="actions">
      <button type="button" class="btn btn-outline min-h-12!" onclick={resetDrafts}
        >{listFilterReset}</button
      >
      <button type="button" class="btn btn-primary min-h-12!" onclick={applyFilters}
        >{listFilterApply}</button
      >
    </div>
  </div>
  <form method="dialog" class="modal-backdrop">
    <button type="submit" aria-label={closeLabel}></button>
  </form>
</dialog>

<FilterOnboarding
  bind:this={filterOnboarding}
  dialog={filterDialog}
  translate={createI18nTranslator(data.uiLocale, currentMessages)}
  targets={["name", "category", "tags", "vocals", "charts", "level", "credits", "actions"]}
/>
