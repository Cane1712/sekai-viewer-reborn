<script lang="ts">
  import FilterOnboarding from "#lib/components/FilterOnboarding.svelte";
  import { browser } from "$app/env";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import Icon from "@iconify/svelte";
  import { untrack } from "svelte";
  import { SvelteURLSearchParams } from "svelte/reactivity";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import { getDynamicStaticAssetURL } from "#lib/assets/static.js";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import { toTimestampMs } from "#lib/time/date-time.js";
  import {
    DEFAULT_CARD_LIST_VIEW_MODE,
    getCardListViewFromSearchParams,
    type CardListViewMode,
    withCardListView
  } from "#lib/card-list-view.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator, getLocalI18nMessages } from "#lib/i18n/runtime.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { UNIT_CODE_ORDER } from "#lib/domain/unit-profile.js";
  import CardListCard from "#lib/components/card/CardListCard.svelte";
  import { createCardFrameLabels } from "#lib/components/card/card-presentation.js";
  import ActiveFilterBar from "#lib/components/shared/ActiveFilterBar.svelte";
  import {
    buildActiveFilterChips,
    getActiveFilterCount,
    ignoreUnhandledFilterGroup,
    removeCardUnitFilter,
    withoutValue,
    type ActiveFilterChip
  } from "#lib/components/shared/active-filter-bar.js";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import ListPager from "#lib/components/shared/ListPager.svelte";
  import ListToolbarButton from "#lib/components/shared/ListToolbarButton.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import {
    CARD_LIST_GRID_CLASS,
    CARD_LIST_TILE_COPY_CLASS,
    CARD_LIST_TILE_META_PLACEHOLDER_CLASS,
    LIST_CARD_ID_CLASS,
    CARD_LIST_TILE_TITLE_CLASS,
    PlaceholderImage,
    UnitIconBadge
  } from "@platform/ui-shell";
  import {
    CARD_LIST_AGENDA_CARD_CLASS,
    CARD_LIST_AGENDA_COPY_CLASS,
    CARD_LIST_AGENDA_ROW_CLASS,
    CARD_LIST_AGENDA_THUMBS_CLASS,
    CARD_LIST_COMFY_BODY_CLASS,
    CARD_LIST_COMFY_THUMBS_CLASS
  } from "#lib/styles/card-list.js";
  import type { CardListPage, CardListItem as CardListItemType } from "#lib/server/card-list.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { createListReturn } from "#lib/list-return.svelte.js";
  import { createListPaging } from "#lib/list-paging.svelte.js";
  import type { PageData } from "./$types";

  type CardListPagePayload = CardListPage;
  type CardListItem = CardListItemType;
  type CardListFilterOption = { value: string; label: string };
  type CardListQueryState = {
    sortBy: CardListSortBy;
    sortOrder: CardListSortOrder;
    name: string;
    unit: string[];
    character: string[];
    skill: string[];
    type: string[];
    attr: string[];
    rarity: string[];
    supportUnit: string[];
    has3dmvCutIn: boolean;
    spoiler: boolean;
  };
  type CardListFilterMeta = {
    unit: CardListFilterOption[];
    character: CardListFilterOption[];
    skill: CardListFilterOption[];
    type: CardListFilterOption[];
  };
  type CardListSortBy = "releaseAt" | "id";
  type CardListSortOrder = "asc" | "desc";

  type CardListPageData = Omit<PageData, "initialQuery" | "filterMeta"> & {
    initialQuery: CardListQueryState;
    filterMeta?: CardListFilterMeta;
  };

  let { data }: { data: CardListPageData } = $props();
  const fallbackMessages = getLocalI18nMessages(["common", "card", "event", "error"]);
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
  const getInitialI18nText = (key: string): string =>
    createI18nTranslator(data.uiLocale, currentMessages)(key);
  let items = $state<CardListItem[]>([]);
  let currentPage = $state(1);
  let hasNext = $state(false);
  let total = $state<number | null>(null);
  let totalPages = $state<number | null>(null);
  // Scrolling loads more items into one list; page mode shows one numbered page (?page=N).
  const paging = createListPaging({
    pageHref: (pageNumber) => getPageHref(pageNumber),
    scrollHref: () => getCardListHref(data.region)
  });
  const pagesMode = $derived(paging.pages);
  let isLoading = $state(false);
  let isInitialLoading = $state(true);
  let isReloadingFirstPage = $state(false);
  let loadedRegion = $state("");
  let errorMessage = $state<string | null>(null);
  let sentinel: HTMLDivElement | null = $state(null);
  let resultsField: HTMLDivElement | null = $state(null);
  let isLoadMoreHintVisible = $state(false);
  let isTouchPointer = $state(false);
  let lastTouchY = $state<number | null>(null);
  let sortBy = $state<CardListSortBy>("releaseAt");
  let sortOrder = $state<CardListSortOrder>("desc");
  let nameFilter = $state("");
  let unitFilter = $state<string[]>([]);
  let characterFilter = $state<string[]>([]);
  let skillFilter = $state<string[]>([]);
  let typeFilter = $state<string[]>([]);
  let attrFilter = $state<string[]>([]);
  let rarityFilter = $state<string[]>([]);
  let supportUnitFilter = $state<string[]>([]);
  let has3dmvCutInFilter = $state(false);
  let spoilerFilter = $state(false);
  let filterNameDraft = $state("");
  let filterUnitDraft = $state<string[]>([]);
  let filterCharacterDraft = $state<string[]>([]);
  let filterSkillDraft = $state<string[]>([]);
  let filterTypeDraft = $state<string[]>([]);
  let filterAttrDraft = $state<string[]>([]);
  let filterRarityDraft = $state<string[]>([]);
  let filterSupportUnitDraft = $state<string[]>([]);
  let has3dmvCutInDraft = $state(false);
  let filterDialog: HTMLDialogElement | null = $state(null);
  let filterOnboarding: { available: () => boolean; start: () => void } | undefined = $state();
  let filterGuideAvailable = $state(false);
  const getUrlViewMode = (): CardListViewMode | null =>
    getCardListViewFromSearchParams(page.url.searchParams);
  let viewMode = $state<CardListViewMode>(getUrlViewMode() ?? DEFAULT_CARD_LIST_VIEW_MODE);
  let viewModeNavigationKey = $state<string | null>(null);
  let spoilerContentAppliedState = $state<boolean | null>(null);
  let homeLabel = $state(getInitialI18nText("shared.shell.home"));
  let idLabel = $state(getInitialI18nText("idLabel"));
  let closeLabel = $state(getInitialI18nText("shared.action.close"));
  let cardListTitle = $state(getInitialI18nText("navigation.cards"));
  let cardListEmpty = $state(getInitialI18nText("cardListEmpty"));
  let cardListLoadingMore = $state(getInitialI18nText("cardListLoadingMore"));
  let listLoadMoreHintDesktop = $state(getInitialI18nText("listLoadMoreHintDesktop"));
  let listLoadMoreHintMobile = $state(getInitialI18nText("listLoadMoreHintMobile"));
  let cardListLoadFailed = $state(getInitialI18nText("cardListLoadFailed"));
  let listRetry = $state(getInitialI18nText("shared.action.retry"));
  let cardListEnd = $state(getInitialI18nText("cardListEnd"));
  let listSortById = $state(getInitialI18nText("listSortById"));
  let listSortByReleaseAt = $state(getInitialI18nText("listSortByReleaseAt"));
  let listOpenFilters = $state(getInitialI18nText("listOpenFilters"));
  let listFiltersTitle = $state(getInitialI18nText("listFiltersTitle"));
  let filterGuideLabel = $state(getInitialI18nText("filterGuide.openLabel"));
  let cardListFilterNameLabel = $state(getInitialI18nText("cardListFilterNameLabel"));
  let cardListFilterNamePlaceholder = $state(getInitialI18nText("cardListFilterNamePlaceholder"));
  let cardListFilterAttrLabel = $state(getInitialI18nText("shared.game.attribute"));
  let cardListFilterCharacterLabel = $state(getInitialI18nText("shared.game.character"));
  let cardListFilter3dmvCutInLabel = $state(getInitialI18nText("cardListFilter3dmvCutInLabel"));
  let cardListFilterRarityLabel = $state(getInitialI18nText("shared.game.rarity"));
  let cardListFilterSkillLabel = $state(getInitialI18nText("shared.game.skill"));
  let cardListFilterSupportUnitLabel = $state(getInitialI18nText("cardListFilterSupportUnitLabel"));
  let cardListFilterTypeLabel = $state(getInitialI18nText("typeLabel"));
  const createSkillTypeLabels = (translate: (key: string) => string): Record<string, string> => ({
    score_up: translate("cardSkillType.score_up"),
    judgment_up: translate("cardSkillType.judgment_up"),
    life_recovery: translate("cardSkillType.life_recovery"),
    perfect_score_up: translate("cardSkillType.perfect_score_up"),
    life_score_up: translate("cardSkillType.life_score_up")
  });
  const createSupplyTypeLabels = (translate: (key: string) => string): Record<string, string> => ({
    normal: translate("cardSupplyType.normal"),
    birthday: translate("cardSupplyType.birthday"),
    term_limited: translate("cardSupplyType.term_limited"),
    colorful_festival_limited: translate("cardSupplyType.colorful_festival_limited"),
    bloom_festival_limited: translate("cardSupplyType.bloom_festival_limited"),
    unit_event_limited: translate("cardSupplyType.unit_event_limited"),
    collaboration_limited: translate("cardSupplyType.collaboration_limited")
  });
  let skillTypeLabels = $state(createSkillTypeLabels(getInitialI18nText));
  let supplyTypeLabels = $state(createSupplyTypeLabels(getInitialI18nText));
  let cardListFilterUnitLabel = $state(getInitialI18nText("shared.game.unit"));
  let listFilterReset = $state(getInitialI18nText("listFilterReset"));
  let listFilterApply = $state(getInitialI18nText("listFilterApply"));
  let cardListLoading = $state(getInitialI18nText("cardListLoading"));
  let listViewGrid = $state(getInitialI18nText("listViewGrid"));
  let listPagingPages = $state(getInitialI18nText("listPagingPages"));
  let listPagerLabel = $state(getInitialI18nText("listPagerLabel"));
  let listPagerPrevious = $state(getInitialI18nText("listPagerPrevious"));
  let listPagerNext = $state(getInitialI18nText("listPagerNext"));
  let listViewAgenda = $state(getInitialI18nText("listViewAgenda"));
  let cardListViewComfy = $state(getInitialI18nText("cardListViewComfy"));
  let cardListCharacterFallback = $state(getInitialI18nText("cardListCharacterFallback"));
  let cardListReleaseLabel = $state(getInitialI18nText("cardListReleaseLabel"));
  let cardImageAltSuffix = $state(getInitialI18nText("cardImageAltSuffix"));
  let cardFrameLabels = $state(createCardFrameLabels(getInitialI18nText));
  let spoilerContentLabel = $state(getInitialI18nText("spoilerContent"));
  let clearAllLabel = $state(getInitialI18nText("listFilterClearAll"));
  const tf = $derived(
    createI18nFormatter(data.uiLocale, createI18nTranslator(data.uiLocale, currentMessages))
  );
  const contentDisplaySettings = getContentDisplaySettings();
  const emptyFilterMeta: CardListFilterMeta = {
    unit: [],
    character: [],
    skill: [],
    type: []
  };

  const attrOptions = ["cute", "mysterious", "cool", "happy", "pure"] as const;
  const rarityOptions = [
    "rarity_1",
    "rarity_2",
    "rarity_3",
    "rarity_4",
    "rarity_birthday"
  ] as const;
  const supportUnitOptions = ["none", ...UNIT_CODE_ORDER.filter((unit) => unit !== "piapro")];
  let filterMeta = $state<CardListFilterMeta>(emptyFilterMeta);
  let filterMetaRequestId = 0;

  const formatOptionLabel = (value: string): string =>
    value
      .replaceAll("_", " ")
      .split(" ")
      .map((segment) => segment.slice(0, 1).toUpperCase() + segment.slice(1))
      .join(" ");

  const getRarityLabel = (value: string): string => {
    if (value === "rarity_birthday") {
      return "BD";
    }

    return `${value.replace("rarity_", "")}*`;
  };

  const getUnitOptionLabel = (value: string): string =>
    filterMeta.unit.find((option) => option.value === value)?.label ?? formatOptionLabel(value);

  const getSkillOptionLabel = (value: string): string =>
    skillTypeLabels[value] ?? formatOptionLabel(value);
  const getTypeOptionLabel = (value: string): string =>
    supplyTypeLabels[value] ?? formatOptionLabel(value);

  const getSupportUnitOptionLabel = (value: string): string =>
    value === "none" ? getUnitOptionLabel("piapro") : getUnitOptionLabel(value);

  const isPiaproUnitSelected = (values: string[]): boolean => values.includes("piapro");
  const getVisibleSupportUnitFilter = (units: string[], supportUnits: string[]): string[] =>
    isPiaproUnitSelected(units) ? supportUnits : [];
  const getAttrIconUrl = (value: string): string =>
    getDynamicStaticAssetURL(`card_attr/icon_attribute_${value}.png`);

  const isSpoilerCard = (item: CardListItem): boolean => {
    const releaseAtMs = toTimestampMs(item.releaseAt ?? item.archivePublishedAt);
    return releaseAtMs !== null && releaseAtMs > Date.now();
  };

  const visibleItems = $derived.by(() => {
    if (spoilerFilter) {
      return items;
    }

    return items.filter((item) => !isSpoilerCard(item));
  });

  const syncDraftFiltersFromCurrent = (): void => {
    filterNameDraft = nameFilter;
    filterUnitDraft = [...unitFilter];
    filterCharacterDraft = [...characterFilter];
    filterSkillDraft = [...skillFilter];
    filterTypeDraft = [...typeFilter];
    filterAttrDraft = [...attrFilter];
    filterRarityDraft = [...rarityFilter];
    filterSupportUnitDraft = [...supportUnitFilter];
    has3dmvCutInDraft = has3dmvCutInFilter;
  };

  const hasAnyAppliedFilters = (): boolean =>
    nameFilter.length > 0 ||
    unitFilter.length > 0 ||
    characterFilter.length > 0 ||
    skillFilter.length > 0 ||
    typeFilter.length > 0 ||
    attrFilter.length > 0 ||
    rarityFilter.length > 0 ||
    supportUnitFilter.length > 0 ||
    has3dmvCutInFilter;

  const hasExplicitQueryStateInUrl = (): boolean => {
    if (!browser) {
      return false;
    }

    const searchParams = new URLSearchParams(window.location.search);
    return [
      "sort_by",
      "sort_order",
      "name",
      "unit",
      "character",
      "skill",
      "type",
      "attr",
      "rarity",
      "support_unit",
      "has_3dmv_cut_in",
      "spoiler"
    ].some((key) => searchParams.has(key));
  };

  const getFilterStorageKey = (): string => `content-site:card-list-filters:${data.region}`;
  const getViewModeStorageKey = (): string => "content-site:card-list-view-mode";

  const getCurrentListIdentity = (): string =>
    JSON.stringify({
      region: data.region,
      sortBy,
      sortOrder,
      name: nameFilter,
      unit: unitFilter,
      character: characterFilter,
      skill: skillFilter,
      type: typeFilter,
      attr: attrFilter,
      rarity: rarityFilter,
      supportUnit: supportUnitFilter,
      has3dmvCutIn: has3dmvCutInFilter,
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
    totalPages = null;
    isLoading = false;
    isInitialLoading = true;
    isReloadingFirstPage = false;
    errorMessage = null;
    isLoadMoreHintVisible = false;
    lastTouchY = null;
    loadedRegion = data.region;
  };

  const persistAppliedFilters = (): void => {
    if (!browser) {
      return;
    }

    const payload = {
      sortBy,
      sortOrder,
      name: nameFilter,
      unit: unitFilter,
      character: characterFilter,
      skill: skillFilter,
      type: typeFilter,
      attr: attrFilter,
      rarity: rarityFilter,
      supportUnit: supportUnitFilter,
      has3dmvCutIn: has3dmvCutInFilter
    };

    window.localStorage.setItem(getFilterStorageKey(), JSON.stringify(payload));
  };

  const persistViewMode = (): void => {
    if (!browser) {
      return;
    }

    window.localStorage.setItem(getViewModeStorageKey(), viewMode);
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
        unit?: unknown;
        character?: unknown;
        skill?: unknown;
        type?: unknown;
        attr?: unknown;
        rarity?: unknown;
        supportUnit?: unknown;
        has3dmvCutIn?: unknown;
      };

      const nextSortBy = parsed.sortBy === "id" ? "id" : "releaseAt";
      const nextSortOrder = parsed.sortOrder === "asc" ? "asc" : "desc";
      const nextName = typeof parsed.name === "string" ? parsed.name.trim() : "";
      const nextUnit = Array.isArray(parsed.unit)
        ? parsed.unit
            .filter((v) => typeof v === "string")
            .map((v: string) => v.trim())
            .filter((v: string) => v.length > 0)
        : [];
      const nextCharacter = Array.isArray(parsed.character)
        ? parsed.character
            .filter((v) => typeof v === "string")
            .map((v: string) => v.trim())
            .filter((v: string) => v.length > 0)
        : [];
      const nextSkill = Array.isArray(parsed.skill)
        ? parsed.skill
            .filter((v) => typeof v === "string")
            .map((v: string) => v.trim())
            .filter((v: string) => v.length > 0)
        : [];
      const nextType = Array.isArray(parsed.type)
        ? parsed.type
            .filter((v) => typeof v === "string")
            .map((v: string) => v.trim())
            .filter((v: string) => v.length > 0)
        : [];
      const nextAttr = Array.isArray(parsed.attr)
        ? parsed.attr
            .filter((v) => typeof v === "string")
            .map((v: string) => v.trim())
            .filter((v: string) => v.length > 0)
        : [];
      const nextRarity = Array.isArray(parsed.rarity)
        ? parsed.rarity
            .filter((v) => typeof v === "string")
            .map((v: string) => v.trim())
            .filter((v: string) => v.length > 0)
        : [];
      const nextSupportUnit = Array.isArray(parsed.supportUnit)
        ? parsed.supportUnit
            .filter((v) => typeof v === "string")
            .map((v: string) => v.trim())
            .filter((v: string) => v.length > 0)
        : [];
      const nextHas3dmvCutIn = parsed.has3dmvCutIn === true;

      if (
        nextSortBy === sortBy &&
        nextSortOrder === sortOrder &&
        nextName.length === 0 &&
        nextUnit.length === 0 &&
        nextCharacter.length === 0 &&
        nextSkill.length === 0 &&
        nextType.length === 0 &&
        nextAttr.length === 0 &&
        nextRarity.length === 0 &&
        nextSupportUnit.length === 0 &&
        !nextHas3dmvCutIn
      ) {
        return false;
      }

      sortBy = nextSortBy;
      sortOrder = nextSortOrder;
      nameFilter = nextName;
      unitFilter = nextUnit;
      characterFilter = nextCharacter;
      skillFilter = nextSkill;
      typeFilter = nextType;
      attrFilter = nextAttr;
      rarityFilter = nextRarity;
      supportUnitFilter = getVisibleSupportUnitFilter(nextUnit, nextSupportUnit);
      has3dmvCutInFilter = nextHas3dmvCutIn;
      syncDraftFiltersFromCurrent();
      return true;
    } catch {
      return false;
    }
  };

  const restorePersistedViewMode = (): void => {
    if (!browser) {
      return;
    }

    const stored = window.localStorage.getItem(getViewModeStorageKey());
    if (stored === "grid" || stored === "agenda" || stored === "comfy") {
      viewMode = stored;
    }
  };

  type InitialPageResult = {
    page: CardListPagePayload;
    loadFailed: boolean;
  };

  const applyInitialPage = (result: InitialPageResult): void => {
    items = result.page.items;
    currentPage = result.page.pagination.page;
    hasNext = result.page.pagination.hasNext;
    total = result.page.pagination.total;
    totalPages = result.page.pagination.totalPages;
    errorMessage = result.loadFailed ? getInitialI18nText("cardListLoadFailed") : null;

    // Initialize filter/sort state from server query params once per navigation.
    // Must be here (not in a $effect) to avoid effect_update_depth_exceeded:
    // writing reactive state inside $effect triggers re-run → infinite loop.
    sortBy = data.initialQuery.sortBy;
    sortOrder = data.initialQuery.sortOrder;
    nameFilter = data.initialQuery.name;
    unitFilter = [...data.initialQuery.unit];
    characterFilter = [...data.initialQuery.character];
    skillFilter = [...data.initialQuery.skill];
    typeFilter = [...data.initialQuery.type];
    attrFilter = [...data.initialQuery.attr];
    rarityFilter = [...data.initialQuery.rarity];
    // Support units apply only with Virtual Singer, as in the dialog and the request.
    supportUnitFilter = getVisibleSupportUnitFilter(unitFilter, data.initialQuery.supportUnit);
    has3dmvCutInFilter = data.initialQuery.has3dmvCutIn;
    spoilerFilter = data.initialQuery.spoiler;
    syncDraftFiltersFromCurrent();

    if (browser && hasExplicitQueryStateInUrl()) {
      persistAppliedFilters();
    }

    isInitialLoading = false;
    loadedRegion = data.region;
    // Post-initial reconciliation: persisted filters and spoiler preference.
    // These must run AFTER isInitialLoading=false and filter state is set from
    // the server load, to avoid racing with applyInitialPage's own state writes.
    let needsReload = false;

    // Restore persisted filters only when the URL has no explicit filter/sort
    // query params (same guard as the old $effect, but now sequential).
    if (browser && !hasExplicitQueryStateInUrl()) {
      if (restorePersistedFilters()) {
        persistAppliedFilters();
        needsReload = true;
      }
    }

    // Reconcile spoiler preference: if the user's content display setting differs
    // from the server-loaded state, reload with the correct spoiler filter.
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

  type CardListReturnState = {
    items: CardListItem[];
    page: number;
    hasNext: boolean;
    total: number | null;
    totalPages: number | null;
    query: CardListQueryState;
  };

  // Coming back through history shows the list as it was left instead of reloading it.
  const listReturn = createListReturn<CardListReturnState>({
    root: () => resultsField,
    spoiler: () => contentDisplaySettings.showSpoilerContent,
    capture: () =>
      isInitialLoading || isReloadingFirstPage || data.region !== loadedRegion || errorMessage
        ? null
        : {
            itemCount: items.length,
            state: {
              items: $state.snapshot(items) as CardListItem[],
              page: currentPage,
              hasNext,
              total,
              totalPages,
              query: {
                sortBy,
                sortOrder,
                name: nameFilter,
                unit: [...unitFilter],
                character: [...characterFilter],
                skill: [...skillFilter],
                type: [...typeFilter],
                attr: [...attrFilter],
                rarity: [...rarityFilter],
                supportUnit: [...supportUnitFilter],
                has3dmvCutIn: has3dmvCutInFilter,
                spoiler: spoilerFilter
              }
            }
          }
  });

  const applyReturnedList = (restored: CardListReturnState): void => {
    items = restored.items;
    currentPage = restored.page;
    hasNext = restored.hasNext;
    total = restored.total;
    totalPages = restored.totalPages;
    isLoading = false;
    isInitialLoading = false;
    isReloadingFirstPage = false;
    errorMessage = null;
    isLoadMoreHintVisible = false;
    lastTouchY = null;
    loadedRegion = data.region;
    sortBy = restored.query.sortBy;
    sortOrder = restored.query.sortOrder;
    nameFilter = restored.query.name;
    unitFilter = [...restored.query.unit];
    characterFilter = [...restored.query.character];
    skillFilter = [...restored.query.skill];
    typeFilter = [...restored.query.type];
    attrFilter = [...restored.query.attr];
    rarityFilter = [...restored.query.rarity];
    supportUnitFilter = [...restored.query.supportUnit];
    has3dmvCutInFilter = restored.query.has3dmvCutIn;
    spoilerFilter = restored.query.spoiler;
    spoilerContentAppliedState = restored.query.spoiler;
    syncDraftFiltersFromCurrent();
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
    const requestId = ++filterMetaRequestId;
    filterMeta = emptyFilterMeta;

    void Promise.resolve(data.filterMeta as unknown as CardListFilterMeta)
      .then((nextFilterMeta) => {
        if (requestId !== filterMetaRequestId) {
          return;
        }

        filterMeta = nextFilterMeta ?? emptyFilterMeta;
      })
      .catch(() => {
        if (requestId !== filterMetaRequestId) {
          return;
        }

        filterMeta = emptyFilterMeta;
      });
  });

  $effect(() => {
    if (!browser) {
      return;
    }

    const urlViewMode = getUrlViewMode();
    const navigationKey = `${page.url.pathname}:${urlViewMode ?? "none"}`;
    if (viewModeNavigationKey === navigationKey) {
      return;
    }

    viewModeNavigationKey = navigationKey;
    viewMode = urlViewMode ?? DEFAULT_CARD_LIST_VIEW_MODE;
    if (urlViewMode === null) {
      restorePersistedViewMode();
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
    const isInitialSpoilerState = spoilerContentAppliedState === null;
    // On initial mount, applyInitialPage handles spoiler reconciliation after
    // the server load settles. Skip here to avoid a race between the effect's
    // reloadFirstPage() and applyInitialPage resetting filter state.
    if (isInitialSpoilerState) {
      return;
    }

    if (spoilerContentAppliedState === nextShowSpoilerContent) {
      return;
    }

    spoilerContentAppliedState = nextShowSpoilerContent;
    spoilerFilter = nextShowSpoilerContent;
    void reloadFirstPage();
  });

  const applyTranslations = (translate: (key: string) => string): void => {
    homeLabel = translate("shared.shell.home");
    idLabel = translate("idLabel");
    closeLabel = translate("shared.action.close");
    cardListTitle = translate("navigation.cards");
    cardListEmpty = translate("cardListEmpty");
    cardListLoadingMore = translate("cardListLoadingMore");
    listLoadMoreHintDesktop = translate("listLoadMoreHintDesktop");
    listLoadMoreHintMobile = translate("listLoadMoreHintMobile");
    cardListLoadFailed = translate("cardListLoadFailed");
    listRetry = translate("shared.action.retry");
    cardListEnd = translate("cardListEnd");
    listSortById = translate("listSortById");
    listSortByReleaseAt = translate("listSortByReleaseAt");
    listOpenFilters = translate("listOpenFilters");
    listFiltersTitle = translate("listFiltersTitle");
    filterGuideLabel = translate("filterGuide.openLabel");
    cardListFilterNameLabel = translate("cardListFilterNameLabel");
    cardListFilterNamePlaceholder = translate("cardListFilterNamePlaceholder");
    cardListFilterAttrLabel = translate("shared.game.attribute");
    cardListFilterCharacterLabel = translate("shared.game.character");
    cardListFilter3dmvCutInLabel = translate("cardListFilter3dmvCutInLabel");
    cardListFilterRarityLabel = translate("shared.game.rarity");
    cardListFilterSkillLabel = translate("shared.game.skill");
    cardListFilterSupportUnitLabel = translate("cardListFilterSupportUnitLabel");
    cardListFilterTypeLabel = translate("typeLabel");
    skillTypeLabels = createSkillTypeLabels(translate);
    supplyTypeLabels = createSupplyTypeLabels(translate);
    cardListFilterUnitLabel = translate("shared.game.unit");
    listFilterReset = translate("listFilterReset");
    listFilterApply = translate("listFilterApply");
    cardListLoading = translate("cardListLoading");
    listViewGrid = translate("listViewGrid");
    listPagingPages = translate("listPagingPages");
    listPagerLabel = translate("listPagerLabel");
    listPagerPrevious = translate("listPagerPrevious");
    listPagerNext = translate("listPagerNext");
    listViewAgenda = translate("listViewAgenda");
    cardListViewComfy = translate("cardListViewComfy");
    cardListCharacterFallback = translate("cardListCharacterFallback");
    cardListReleaseLabel = translate("cardListReleaseLabel");
    cardImageAltSuffix = translate("cardImageAltSuffix");
    cardFrameLabels = createCardFrameLabels(translate);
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
    searchParams.set("spoiler", String(spoilerFilter));

    if (nameFilter) {
      searchParams.set("name", nameFilter);
    }

    unitFilter.forEach((value) => {
      searchParams.append("unit", value);
    });

    characterFilter.forEach((value) => {
      searchParams.append("character", value);
    });

    skillFilter.forEach((value) => {
      searchParams.append("skill", value);
    });

    typeFilter.forEach((value) => {
      searchParams.append("type", value);
    });

    attrFilter.forEach((value) => {
      searchParams.append("attr", value);
    });

    rarityFilter.forEach((value) => {
      searchParams.append("rarity", value);
    });

    getVisibleSupportUnitFilter(unitFilter, supportUnitFilter).forEach((value) => {
      searchParams.append("support_unit", value);
    });

    if (has3dmvCutInFilter) {
      searchParams.set("has_3dmv_cut_in", "true");
    }

    return searchParams;
  };

  const getDataHref = (page: number): string => {
    const searchParams = createListSearchParams(page);
    return `${resolve("/cards/[region]/data", { region: data.region })}?${searchParams.toString()}`;
  };

  const getViewModeForNavigation = (): CardListViewMode | null =>
    getUrlViewMode() ?? (viewMode === DEFAULT_CARD_LIST_VIEW_MODE ? null : viewMode);

  const syncPageUrl = (): void => {
    if (!browser) {
      return;
    }

    const searchParams = createListSearchParams(currentPage);
    if (!pagesMode) {
      searchParams.delete("page");
    }
    const pathname = resolve("/cards/[region]", { region: data.region });
    const query = searchParams.toString();
    const nextUrl = query.length > 0 ? `${pathname}?${query}` : pathname;
    goto(withCardListView(nextUrl, getViewModeForNavigation()), { shallow: true, replace: true });
  };

  const syncViewUrl = (nextViewMode: CardListViewMode): void => {
    if (!browser) {
      return;
    }

    const currentUrl = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    goto(withCardListView(currentUrl, nextViewMode), { shallow: true, replace: true });
  };

  const getBreadcrumbItems = () => [
    {
      label: homeLabel,
      href: resolve("/")
    },
    {
      label: cardListTitle
    }
  ];

  const getCardListHref = (region: string): string => {
    const searchParams = createListSearchParams(1);
    searchParams.delete("page");
    const query = searchParams.toString();
    const pathname = resolve("/cards/[region]", { region });
    const href = query.length > 0 ? `${pathname}?${query}` : pathname;
    return withCardListView(href, getViewModeForNavigation());
  };

  const getPageHref = (pageNumber: number): string => {
    const searchParams = createListSearchParams(pageNumber);
    const pathname = resolve("/cards/[region]", { region: data.region });
    return withCardListView(`${pathname}?${searchParams.toString()}`, getViewModeForNavigation());
  };

  const retryList = (): void => {
    if (pagesMode) {
      paging.retry(currentPage);
      return;
    }

    void loadNextPage();
  };

  const getCardDetailHref = (item: CardListItem): string =>
    withCardListView(
      resolve("/card/[region]/[id]", { region: data.region, id: item.id }),
      getViewModeForNavigation()
    );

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
            href: getCardListHref(regionOption),
            active: false
          }
    );

  const mergeItems = (currentItems: CardListItem[], nextItems: CardListItem[]): CardListItem[] => {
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
        throw new Error("Failed to load card list page.");
      }

      const nextPage = (await response.json()) as CardListPagePayload;
      if (!isCurrentListRequest(requestId, listIdentity)) {
        return;
      }

      items = mergeItems(items, nextPage.items);
      currentPage = nextPage.pagination.page;
      hasNext = nextPage.pagination.hasNext;
    } catch {
      if (isCurrentListRequest(requestId, listIdentity)) {
        errorMessage = cardListLoadFailed;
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
        throw new Error("Failed to load first card list page.");
      }

      const nextPage = (await response.json()) as CardListPagePayload;
      if (!isCurrentListRequest(requestId, listIdentity)) {
        return;
      }

      items = nextPage.items;
      currentPage = nextPage.pagination.page;
      hasNext = nextPage.pagination.hasNext;
      total = nextPage.pagination.total;
      totalPages = nextPage.pagination.totalPages;
      syncPageUrl();
    } catch {
      if (isCurrentListRequest(requestId, listIdentity)) {
        errorMessage = cardListLoadFailed;
        total = null;
      }
    } finally {
      if (isCurrentListRequest(requestId, listIdentity)) {
        isReloadingFirstPage = false;
        isLoading = false;
      }
    }
  };

  const toggleSortBy = (nextSortBy: CardListSortBy): void => {
    if (nextSortBy !== sortBy) {
      sortBy = nextSortBy;
      sortOrder = "desc";
    } else {
      sortOrder = sortOrder === "desc" ? "asc" : "desc";
    }

    persistAppliedFilters();
    void reloadFirstPage();
  };

  const setViewMode = (nextViewMode: CardListViewMode): void => {
    viewMode = nextViewMode;
    persistViewMode();
    syncViewUrl(nextViewMode);
  };

  const openFilterDialog = (): void => {
    syncDraftFiltersFromCurrent();
    filterGuideAvailable = filterOnboarding?.available() ?? false;
    filterDialog?.showModal();
  };

  const resetFilterDrafts = (): void => {
    filterNameDraft = "";
    filterUnitDraft = [];
    filterCharacterDraft = [];
    filterSkillDraft = [];
    filterTypeDraft = [];
    filterAttrDraft = [];
    filterRarityDraft = [];
    filterSupportUnitDraft = [];
    has3dmvCutInDraft = false;
  };

  const applyFilters = (): void => {
    const nextName = filterNameDraft.trim();
    const nextUnit = filterUnitDraft;
    const nextCharacter = filterCharacterDraft;
    const nextSkill = filterSkillDraft;
    const nextType = filterTypeDraft;
    const nextAttr = filterAttrDraft;
    const nextRarity = filterRarityDraft;
    const nextSupportUnit = getVisibleSupportUnitFilter(nextUnit, filterSupportUnitDraft);
    const nextHas3dmvCutIn = has3dmvCutInDraft;

    const hasChanged =
      nextName !== nameFilter ||
      nextUnit.length !== unitFilter.length ||
      nextUnit.some((v, i) => v !== unitFilter[i]) ||
      nextCharacter.length !== characterFilter.length ||
      nextCharacter.some((v, i) => v !== characterFilter[i]) ||
      nextSkill.length !== skillFilter.length ||
      nextSkill.some((v, i) => v !== skillFilter[i]) ||
      nextType.length !== typeFilter.length ||
      nextType.some((v, i) => v !== typeFilter[i]) ||
      nextAttr.length !== attrFilter.length ||
      nextAttr.some((v, i) => v !== attrFilter[i]) ||
      nextRarity.length !== rarityFilter.length ||
      nextRarity.some((v, i) => v !== rarityFilter[i]) ||
      nextSupportUnit.length !== supportUnitFilter.length ||
      nextSupportUnit.some((v, i) => v !== supportUnitFilter[i]) ||
      nextHas3dmvCutIn !== has3dmvCutInFilter;

    nameFilter = nextName;
    unitFilter = nextUnit;
    characterFilter = nextCharacter;
    skillFilter = nextSkill;
    typeFilter = nextType;
    attrFilter = nextAttr;
    rarityFilter = nextRarity;
    supportUnitFilter = nextSupportUnit;
    has3dmvCutInFilter = nextHas3dmvCutIn;
    persistAppliedFilters();
    filterDialog?.close();

    if (hasChanged) {
      void reloadFirstPage();
    }
  };

  const activeFilterChips = $derived(
    buildActiveFilterChips([
      { kind: "text", group: "name", label: cardListFilterNameLabel, value: nameFilter },
      {
        kind: "values",
        group: "unit",
        values: unitFilter,
        label: getUnitOptionLabel,
        icon: (value) => ({ kind: "unit", unit: value })
      },
      {
        kind: "values",
        group: "supportUnit",
        values: getVisibleSupportUnitFilter(unitFilter, supportUnitFilter),
        label: (value) => `${cardListFilterSupportUnitLabel}: ${getSupportUnitOptionLabel(value)}`,
        icon: (value) => ({ kind: "unit", unit: value, mapNoneToPiapro: true })
      },
      {
        kind: "values",
        group: "character",
        values: characterFilter,
        label: (value) =>
          filterMeta.character.find((option) => option.value === value)?.label ?? value,
        icon: (value) => ({ kind: "character", characterId: value })
      },
      { kind: "values", group: "skill", values: skillFilter, label: getSkillOptionLabel },
      { kind: "values", group: "type", values: typeFilter, label: getTypeOptionLabel },
      {
        kind: "values",
        group: "attr",
        values: attrFilter,
        label: formatOptionLabel,
        icon: (value) => ({ kind: "image", src: getAttrIconUrl(value) })
      },
      { kind: "values", group: "rarity", values: rarityFilter, label: getRarityLabel },
      {
        kind: "toggle",
        group: "has3dmvCutIn",
        label: cardListFilter3dmvCutInLabel,
        active: has3dmvCutInFilter
      }
    ])
  );
  const filterCount = $derived(
    getActiveFilterCount({
      loading: isInitialLoading || isReloadingFirstPage || data.region !== loadedRegion,
      total,
      items,
      visibleItems,
      hasNext,
      format: (count) => tf("card.count", { count })
    })
  );
  // Filters change only once the list has loaded and no request is in flight.
  const isListBusy = $derived(isInitialLoading || isLoading || data.region !== loadedRegion);

  // Removing a chip goes through the same state, storage, and reload as Apply.
  const removeFilterChip = (
    chip: ActiveFilterChip<(typeof activeFilterChips)[number]["group"]>
  ): void => {
    if (isListBusy) return;
    switch (chip.group) {
      case "name":
        nameFilter = "";
        break;
      case "unit":
        ({ unit: unitFilter, supportUnit: supportUnitFilter } = removeCardUnitFilter(
          unitFilter,
          supportUnitFilter,
          chip.value
        ));
        break;
      case "supportUnit":
        supportUnitFilter = withoutValue(supportUnitFilter, chip.value);
        break;
      case "character":
        characterFilter = withoutValue(characterFilter, chip.value);
        break;
      case "skill":
        skillFilter = withoutValue(skillFilter, chip.value);
        break;
      case "type":
        typeFilter = withoutValue(typeFilter, chip.value);
        break;
      case "attr":
        attrFilter = withoutValue(attrFilter, chip.value);
        break;
      case "rarity":
        rarityFilter = withoutValue(rarityFilter, chip.value);
        break;
      case "has3dmvCutIn":
        has3dmvCutInFilter = false;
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

  const toggleDraftValue = (values: string[], value: string, checked: boolean): string[] =>
    checked ? [...values, value] : values.filter((v) => v !== value);

  const getSortOrderIcon = (targetSortBy: CardListSortBy): string =>
    sortBy === targetSortBy && sortOrder === "asc" ? "mdi:arrow-up" : "mdi:arrow-down";

  const getSortButtonClass = (targetSortBy: CardListSortBy): string =>
    sortBy === targetSortBy ? "btn-primary" : "btn-outline border-primary text-primary";

  const getViewButtonClass = (targetViewMode: CardListViewMode): string =>
    viewMode === targetViewMode ? "btn-primary" : "btn-outline border-primary text-primary";

  const getListGridClass = (): string => {
    if (viewMode === "agenda") {
      return "grid grid-cols-1 gap-4 lg:grid-cols-2 2xl:grid-cols-3";
    }

    if (viewMode === "comfy") {
      return "grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6";
    }

    return CARD_LIST_GRID_CLASS;
  };

  const getSelectedFilterButtonClass = (selected: boolean): string =>
    selected ? "btn-primary" : "btn-outline border-base-content/20 text-primary";

  const getFilterButtonClass = (values: string[], value: string): string =>
    getSelectedFilterButtonClass(values.includes(value));
</script>

<svelte:head>
  <title>{createPageTitle(`${cardListTitle} ${regionLabels[data.region]}`)}</title>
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
          icon="mdi:clock-outline"
          label={listSortByReleaseAt}
          ariaLabel={`${listSortByReleaseAt} (${sortBy === "releaseAt" ? sortOrder : "desc"})`}
          sortIndicatorIcon={sortBy === "releaseAt" ? getSortOrderIcon("releaseAt") : undefined}
          class={`join-item ${getSortButtonClass("releaseAt")}`}
          onclick={() => toggleSortBy("releaseAt")}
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
      <div class="join">
        <ListToolbarButton
          icon="mdi:view-grid-outline"
          label={listViewGrid}
          class={`join-item ${getViewButtonClass("grid")}`}
          onclick={() => setViewMode("grid")}
        />
        <ListToolbarButton
          icon="mdi:view-agenda-outline"
          label={listViewAgenda}
          class={`join-item ${getViewButtonClass("agenda")}`}
          onclick={() => setViewMode("agenda")}
        />
        <ListToolbarButton
          icon="mdi:view-comfy-outline"
          label={cardListViewComfy}
          class={`join-item ${getViewButtonClass("comfy")}`}
          onclick={() => setViewMode("comfy")}
        />
      </div>

      <ListToolbarButton
        icon="mdi:book-open-page-variant-outline"
        label={listPagingPages}
        pressed={pagesMode}
        class={pagesMode ? "btn-primary" : "btn-outline border-primary text-primary"}
        onclick={paging.toggle}
      />

      <ListToolbarButton
        id="list-filter-button"
        icon="mdi:funnel"
        label={listOpenFilters}
        class={hasAnyAppliedFilters()
          ? "btn-primary shadow-sm"
          : "btn-outline border-primary text-primary"}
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
      <span class="ml-3 text-sm opacity-70">{cardListLoading}</span>
    </div>
  {:else if isInitialLoading || data.region !== loadedRegion}
    <div
      role="status"
      aria-busy="true"
      aria-label={cardListLoading}
      class={`archive-results-field ${getListGridClass()}`}
    >
      {#each Array.from({ length: 12 }, (_, index) => index) as index (index)}
        {#if viewMode === "grid"}
          <!-- Matches the grid card: 16:9 art, the ID line, one title line, and the character
               row. -->
          <div class="archive-card-skeleton overflow-hidden rounded-2xl border" aria-hidden="true">
            <div class="skeleton aspect-video w-full rounded-none"></div>
            <div class={CARD_LIST_TILE_COPY_CLASS}>
              <div class={`skeleton h-lh w-12 rounded ${LIST_CARD_ID_CLASS}`}></div>
              <div class={`skeleton h-lh w-3/4 rounded ${CARD_LIST_TILE_TITLE_CLASS}`}></div>
              <div class={`skeleton ${CARD_LIST_TILE_META_PLACEHOLDER_CLASS}`}></div>
            </div>
          </div>
        {:else if viewMode === "agenda"}
          <!-- Matches the agenda row: two square thumbnails beside the badges, title, character,
               and release date. -->
          <div
            class={`archive-card-skeleton rounded-2xl border ${CARD_LIST_AGENDA_CARD_CLASS}`}
            aria-hidden="true"
          >
            <div class={CARD_LIST_AGENDA_ROW_CLASS}>
              <div class={CARD_LIST_AGENDA_THUMBS_CLASS}>
                <div class="skeleton aspect-square rounded-xl"></div>
                <div class="skeleton aspect-square rounded-xl"></div>
              </div>
              <div class={CARD_LIST_AGENDA_COPY_CLASS}>
                <div class="skeleton h-5 w-28 rounded-full"></div>
                <div class="skeleton h-5 w-3/4 rounded"></div>
                <div class="skeleton h-4 w-1/2 rounded"></div>
                <div class="skeleton h-3 w-2/3 rounded"></div>
              </div>
            </div>
          </div>
        {:else}
          <!-- Matches the comfy tile: two square thumbnails above centred badges, title, and
               character. -->
          <div class="archive-card-skeleton rounded-2xl border" aria-hidden="true">
            <div class={CARD_LIST_COMFY_BODY_CLASS}>
              <div class={CARD_LIST_COMFY_THUMBS_CLASS}>
                <div class="skeleton aspect-square rounded-xl"></div>
                <div class="skeleton aspect-square rounded-xl"></div>
              </div>
              <div class="skeleton h-5 w-24 rounded-full"></div>
              <div class="skeleton h-4 w-3/4 rounded"></div>
              <div class="skeleton h-3 w-1/2 rounded"></div>
            </div>
          </div>
        {/if}
      {/each}
    </div>
  {:else if items.length === 0 && errorMessage}
    <div class="alert alert-error">{errorMessage}</div>
  {:else}
    <div bind:this={resultsField} class={`archive-results-field ${getListGridClass()}`}>
      {#each visibleItems as item (item.id)}
        <CardListCard
          href={getCardDetailHref(item)}
          region={data.region}
          {item}
          {viewMode}
          {idLabel}
          {spoilerContentLabel}
          {cardListCharacterFallback}
          {cardListReleaseLabel}
          {cardImageAltSuffix}
          supportUnitLabel={cardListFilterSupportUnitLabel}
          frameLabels={cardFrameLabels}
          getUnitLabel={getUnitOptionLabel}
          displayLocale={data.uiLocale}
        />
      {/each}
    </div>

    {#if errorMessage}
      <div class="archive-list-error flex items-center justify-center gap-3 rounded-2xl border p-3">
        <div class="alert alert-error max-w-xl flex-1">{errorMessage}</div>
        <button
          type="button"
          class="btn btn-outline btn-sm min-h-12! sm:min-h-11!"
          onclick={retryList}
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
            navigation: listPagerLabel,
            previous: listPagerPrevious,
            next: listPagerNext,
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
          <span class="ml-3 text-sm opacity-70">{cardListLoadingMore}</span>
        {:else}
          <span class="text-sm opacity-60">
            {isTouchPointer ? listLoadMoreHintMobile : listLoadMoreHintDesktop}
          </span>
        {/if}
      </div>
    {:else if visibleItems.length > 0}
      <div class="archive-list-end py-3 text-center text-sm">{cardListEnd}</div>
    {/if}

    {#if visibleItems.length === 0 && !errorMessage}
      <div class="archive-list-empty rounded-2xl border py-12 text-center text-sm">
        {cardListEmpty}
      </div>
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

    <div class="mt-4 grid grid-cols-1 gap-3">
      <label class="flex w-full flex-col" data-filter-guide="name">
        <span class="mb-1 text-sm font-medium">{cardListFilterNameLabel}</span>
        <input
          type="text"
          class="input min-h-12 w-full"
          bind:value={filterNameDraft}
          placeholder={cardListFilterNamePlaceholder}
        />
      </label>

      <fieldset class="fieldset w-full gap-2" data-filter-guide="cardUnit">
        <legend class="fieldset-legend text-sm font-medium">{cardListFilterUnitLabel}</legend>
        <div class="flex flex-wrap gap-1.5">
          {#each filterMeta.unit as option (option.value)}
            <label
              class={`btn btn-sm size-12! min-h-12! p-0 ${getFilterButtonClass(filterUnitDraft, option.value)}`}
              title={option.label}
            >
              <input
                type="checkbox"
                class="sr-only"
                checked={filterUnitDraft.includes(option.value)}
                onchange={(e) => {
                  filterUnitDraft = toggleDraftValue(
                    filterUnitDraft,
                    option.value,
                    e.currentTarget.checked
                  );
                }}
                aria-label={option.label}
              />
              <UnitIconBadge unit={option.value} variant="sm" fallbackLabel={option.label} />
            </label>
          {/each}
        </div>
      </fieldset>

      {#if isPiaproUnitSelected(filterUnitDraft)}
        <fieldset class="fieldset w-full gap-2" data-filter-guide="supportUnit">
          <legend class="fieldset-legend text-sm font-medium"
            >{cardListFilterSupportUnitLabel}</legend
          >
          <div class="flex flex-wrap gap-1.5">
            {#each supportUnitOptions as option (`support-unit:${option}`)}
              <label
                class={`btn btn-sm size-12! min-h-12! p-0 ${getFilterButtonClass(filterSupportUnitDraft, option)}`}
                title={getSupportUnitOptionLabel(option)}
              >
                <input
                  type="checkbox"
                  class="sr-only"
                  checked={filterSupportUnitDraft.includes(option)}
                  onchange={(e) => {
                    filterSupportUnitDraft = toggleDraftValue(
                      filterSupportUnitDraft,
                      option,
                      e.currentTarget.checked
                    );
                  }}
                  aria-label={getSupportUnitOptionLabel(option)}
                />
                <UnitIconBadge
                  unit={option}
                  variant="sm"
                  fallbackLabel={getSupportUnitOptionLabel(option)}
                  mapNoneToPiapro
                />
              </label>
            {/each}
          </div>
        </fieldset>
      {/if}

      <fieldset class="fieldset w-full gap-2" data-filter-guide="characters">
        <legend class="fieldset-legend text-sm font-medium">{cardListFilterCharacterLabel}</legend>
        <div class="flex flex-wrap gap-1.5">
          {#each filterMeta.character as option (option.value)}
            <label
              class={`btn btn-sm size-12! min-h-12! p-0 ${getFilterButtonClass(filterCharacterDraft, option.value)}`}
              title={option.label}
            >
              <input
                type="checkbox"
                class="sr-only"
                checked={filterCharacterDraft.includes(option.value)}
                onchange={(e) => {
                  filterCharacterDraft = toggleDraftValue(
                    filterCharacterDraft,
                    option.value,
                    e.currentTarget.checked
                  );
                }}
                aria-label={option.label}
              />
              <CharacterAvatar
                src={getLocalCharacterThumbnailAssetURL(option.value)}
                label={option.label}
                characterId={option.value}
                variant="xs"
                decorative
              />
            </label>
          {/each}
        </div>
      </fieldset>

      <fieldset class="fieldset w-full gap-2" data-filter-guide="skills">
        <legend class="fieldset-legend text-sm font-medium">{cardListFilterSkillLabel}</legend>
        <div class="flex flex-wrap gap-1.5">
          {#each filterMeta.skill as option (option.value)}
            <label
              class={`btn btn-sm min-h-12! ${getFilterButtonClass(filterSkillDraft, option.value)}`}
              title={getSkillOptionLabel(option.value)}
            >
              <input
                type="checkbox"
                class="sr-only"
                checked={filterSkillDraft.includes(option.value)}
                onchange={(e) => {
                  filterSkillDraft = toggleDraftValue(
                    filterSkillDraft,
                    option.value,
                    e.currentTarget.checked
                  );
                }}
                aria-label={getSkillOptionLabel(option.value)}
              />
              <span class="truncate">{getSkillOptionLabel(option.value)}</span>
            </label>
          {/each}
        </div>
      </fieldset>

      <fieldset class="fieldset w-full gap-2" data-filter-guide="cardType">
        <legend class="fieldset-legend text-sm font-medium">{cardListFilterTypeLabel}</legend>
        <div class="flex flex-wrap gap-1.5">
          {#each filterMeta.type as option (option.value)}
            <label
              class={`btn btn-sm min-h-12! ${getFilterButtonClass(filterTypeDraft, option.value)}`}
              title={getTypeOptionLabel(option.value)}
            >
              <input
                type="checkbox"
                class="sr-only"
                checked={filterTypeDraft.includes(option.value)}
                onchange={(e) => {
                  filterTypeDraft = toggleDraftValue(
                    filterTypeDraft,
                    option.value,
                    e.currentTarget.checked
                  );
                }}
                aria-label={getTypeOptionLabel(option.value)}
              />
              <span class="truncate">{getTypeOptionLabel(option.value)}</span>
            </label>
          {/each}
        </div>
      </fieldset>

      <fieldset class="fieldset w-full gap-2" data-filter-guide="appearance">
        <legend class="fieldset-legend text-sm font-medium">{cardListFilterAttrLabel}</legend>
        <div class="join flex w-full flex-wrap">
          {#each attrOptions as option (option)}
            <label
              class={`btn btn-sm join-item size-12! min-h-12! p-0 ${filterAttrDraft.includes(option) ? "btn-primary" : "btn-outline border-base-content/20 text-primary"}`}
              title={formatOptionLabel(option)}
            >
              <input
                type="checkbox"
                class="sr-only"
                checked={filterAttrDraft.includes(option)}
                onchange={(e) => {
                  filterAttrDraft = toggleDraftValue(
                    filterAttrDraft,
                    option,
                    e.currentTarget.checked
                  );
                }}
                aria-label={formatOptionLabel(option)}
              />
              <PlaceholderImage
                src={getAttrIconUrl(option)}
                alt=""
                aria-hidden="true"
                class="size-7 object-contain"
                loading="lazy"
                decoding="async"
              />
            </label>
          {/each}
        </div>
      </fieldset>

      <fieldset class="fieldset w-full gap-2" data-filter-guide="rarity">
        <legend class="fieldset-legend text-sm font-medium">{cardListFilterRarityLabel}</legend>
        <div class="join flex w-full flex-wrap">
          {#each rarityOptions as option (option)}
            <label
              class={`btn btn-sm join-item min-h-12! min-w-12! ${filterRarityDraft.includes(option) ? "btn-primary" : "btn-outline border-base-content/20 text-primary"}`}
              title={getRarityLabel(option)}
            >
              <input
                type="checkbox"
                class="sr-only"
                checked={filterRarityDraft.includes(option)}
                onchange={(e) => {
                  filterRarityDraft = toggleDraftValue(
                    filterRarityDraft,
                    option,
                    e.currentTarget.checked
                  );
                }}
                aria-label={getRarityLabel(option)}
              />
              <span>{getRarityLabel(option)}</span>
            </label>
          {/each}
        </div>
      </fieldset>

      <label
        data-filter-guide="extras"
        class="flex items-center justify-between gap-3 rounded-box border border-base-content/20 px-3 py-2"
      >
        <span class="text-sm font-medium">{cardListFilter3dmvCutInLabel}</span>
        <input
          type="checkbox"
          class="toggle toggle-primary"
          bind:checked={has3dmvCutInDraft}
          aria-label={cardListFilter3dmvCutInLabel}
        />
      </label>
    </div>

    <div class="modal-action flex-wrap gap-2" data-filter-guide="actions">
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

<FilterOnboarding
  bind:this={filterOnboarding}
  dialog={filterDialog}
  translate={createI18nTranslator(data.uiLocale, currentMessages)}
  targets={[
    "name",
    "cardUnit",
    ...(isPiaproUnitSelected(filterUnitDraft) ? ["supportUnit"] : []),
    "characters",
    "skills",
    "cardType",
    "appearance",
    "rarity",
    "extras",
    "actions"
  ]}
/>
