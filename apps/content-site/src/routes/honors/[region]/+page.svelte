<script lang="ts">
  import { browser } from "$app/env";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { SvelteURLSearchParams } from "svelte/reactivity";
  import HonorCatalogue, {
    type HonorCatalogueGroup
  } from "#lib/components/honor/HonorCatalogue.svelte";
  import { defaultBondsHonorView } from "#lib/domain/honor.js";
  import type {
    BondsHonor,
    BondsHonorGroup,
    BondsHonorView,
    BondsHonorViewData,
    HonorGroup
  } from "#lib/domain/honor.js";
  import { getHonorGroupMaxLevel } from "#lib/domain/honor-summary.js";
  import { formatUnitFallbackLabel } from "#lib/domain/unit-profile.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import {
    createHonorDegreeAssetResolver,
    getBondsHonorPartnerUnit,
    getCharacterHonorStyleOptions,
    getLiveMasterPreviewRequirement,
    hasBondsHonorOutfitOption,
    toCatalogueBondsHonorDegree,
    toCatalogueHonorDegree
  } from "#lib/honor-degree.js";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import { createPageTitle } from "#lib/page-title.js";
  import sourceMessages from "@platform/i18n-source/content-site/honor.json";
  import type { PageProps } from "./$types";

  type HonorListQueryState = {
    honorType: string | null;
    name: string;
    sortBy: "id";
    sortOrder: "asc" | "desc";
  };
  type HonorListSortOrder = HonorListQueryState["sortOrder"];

  let { data }: PageProps = $props();
  let resolvedMessages = $state<Record<string, string> | null>(null);
  const messages = $derived({
    ...sourceMessages,
    ...resolveStreamingMessages(data.i18nMessages, ["common"]),
    ...resolvedMessages
  });
  const t = $derived(createI18nTranslator(data.uiLocale, messages));
  const tf = $derived(createI18nFormatter(data.uiLocale, t));

  let items = $state<HonorGroup[]>([]);
  let bondsItems = $state<BondsHonorGroup[]>([]);
  let bondsViewData = $state<BondsHonorViewData | null>(null);
  let currentPage = $state(1);
  let hasNext = $state(false);
  let isInitialLoading = $state(true);
  let isLoadingMore = $state(false);
  let initialError = $state(false);
  let loadMoreError = $state(false);
  let availableHonorTypes = $state<string[]>([]);
  let total = $state<number | null>(null);
  let listRequestId = 0;
  let sortOrder = $state<HonorListSortOrder>("asc");

  const labels = $derived({
    title: t("navigation.honors"),
    home: t("shared.shell.home"),
    search: t("honor.search"),
    searchAction: t("honor.searchAction"),
    loading: t("honor.loading"),
    empty: t("honor.empty"),
    error: t("honor.error"),
    retry: t("shared.action.tryAgain"),
    previous: "",
    next: ""
  });
  const honorTypeLabelKeys: Record<string, string> = {
    achievement: "honor.category.achievement",
    birthday: "honor.category.birthday",
    bonds: "honor.category.bonds",
    character: "honor.category.character",
    event: "honor.category.event",
    rank_match: "honor.category.rank_match"
  };
  const getHonorTypeLabel = (honorType: string | null): string =>
    t(
      honorType === null
        ? "honor.category.all"
        : (honorTypeLabelKeys[honorType] ?? "honor.category.unknown")
    );

  const formatNumber = (value: number): string =>
    new Intl.NumberFormat(data.uiLocale).format(value);

  const rarityLabel = (rarity: string | null): string | undefined => {
    switch (rarity) {
      case "low":
        return t("honor.rarity.low");
      case "middle":
        return t("honor.rarity.middle");
      case "high":
        return t("honor.rarity.high");
      case "highest":
        return t("honor.rarity.highest");
      default:
        return undefined;
    }
  };
  const resolveAsset = $derived(createHonorDegreeAssetResolver(data.region));
  const titleCountLabel = (count: number): string => tf("honor.titleCount", { count });
  const maxLevelLabel = (honors: Parameters<typeof getHonorGroupMaxLevel>[0]): string | null => {
    const level = getHonorGroupMaxLevel(honors);
    return level === null ? null : t("honor.maxLevel").replace("{level}", formatNumber(level));
  };
  // The Bonds list counts titles; every other category counts title groups.
  const totalLabel = $derived(
    total === null
      ? null
      : data.query.honorType === "bonds"
        ? titleCountLabel(total)
        : tf("honor.groupTotal", { count: total })
  );
  const toItem = (item: HonorGroup): HonorCatalogueGroup => {
    const members = item.honors.map((honor) => {
      const styleOptions = getCharacterHonorStyleOptions(honor, item, data.region);
      const degreeFor = (
        _view: BondsHonorView,
        level: number | null,
        backgroundId: number | null,
        wordId: number | null
      ) =>
        toCatalogueHonorDegree(honor, item, level, null, {
          region: data.region,
          backgroundId,
          wordId,
          cataloguePreview: true
        });
      return {
        key: String(honor.id),
        name: honor.name ?? t("honor.unnamed"),
        variantLabel: rarityLabel(honor.honorRarity),
        degree: degreeFor(defaultBondsHonorView, null, null, null),
        degreeFor,
        levels: honor.levels.map((entry) => ({
          value: entry.level,
          description: getLiveMasterPreviewRequirement(honor, entry)
        })),
        styles: styleOptions.map((style) => ({
          ...style,
          backgroundLabel: tf("honor.style.number", { number: style.seq }),
          wordLabel: t(style.seq === 1 ? "honor.style.fan" : "honor.style.oshi")
        }))
      };
    });
    const styled = members.find((member) => member.styles.length > 1);
    const alternate = styled?.styles[1];
    return {
      key: String(item.id),
      name: item.name ?? item.honors[0]?.name ?? t("honor.unnamed"),
      degree: styled?.degree ?? members[0]?.degree,
      alternateDegree:
        styled && alternate
          ? styled.degreeFor(
              defaultBondsHonorView,
              alternate.requiredLevel,
              alternate.id,
              alternate.id
            )
          : undefined,
      countLabel: titleCountLabel(item.honors.length),
      // Each card names its category on the All tab; a category tab already names it.
      typeLabel:
        data.query.honorType === null && item.honorType ? getHonorTypeLabel(item.honorType) : null,
      maxLevelLabel: maxLevelLabel(item.honors),
      members
    };
  };

  const unitLabel = (unit: string): string =>
    bondsViewData?.unitNames[unit] ?? formatUnitFallbackLabel(unit);
  // The pair's words (the same for every rarity) and, for a unit member with a Virtual
  // Singer, the Virtual Singer's own outfit and the partner's unit outfit.
  const toBondsView = (honor: BondsHonor) => {
    const partnerUnit = getBondsHonorPartnerUnit(honor);
    return {
      words: honor.words.map((word) => ({
        id: word.id,
        name: word.name ?? word.assetBundleName ?? t("honor.unnamed"),
        description: word.description
      })),
      outfit:
        bondsViewData && partnerUnit && hasBondsHonorOutfitOption(honor)
          ? { defaultLabel: unitLabel("piapro"), unitLabel: unitLabel(partnerUnit) }
          : null
    };
  };
  // A Bonds group is one character pair; its members are the pair's rarities.
  const toBondsItem = (group: BondsHonorGroup) => ({
    key: `bonds-${group.id}`,
    name: group.name ?? group.honors[0]?.name ?? t("honor.unnamed"),
    degree: group.honors[0] ? toCatalogueBondsHonorDegree(group.honors[0]) : undefined,
    countLabel: titleCountLabel(group.honors.length),
    maxLevelLabel: maxLevelLabel(group.honors),
    bondsView: group.honors[0] ? toBondsView(group.honors[0]) : undefined,
    members: group.honors.map((honor) => ({
      key: String(honor.id),
      name: honor.name ?? t("honor.unnamed"),
      variantLabel: rarityLabel(honor.honorRarity),
      degree: toCatalogueBondsHonorDegree(honor),
      degreeFor: (view: BondsHonorView, level: number | null) =>
        toCatalogueBondsHonorDegree(honor, view, bondsViewData, level),
      levels: honor.levels.map((entry) => ({ value: entry.level, description: entry.description }))
    }))
  });
  // Pages split the Bonds list by honor, so a pair can straddle two pages.
  const appendBondsGroups = (
    current: BondsHonorGroup[],
    next: BondsHonorGroup[]
  ): BondsHonorGroup[] => {
    const last = current.at(-1);
    const [first, ...rest] = next;
    if (!last || !first || last.id !== first.id) return [...current, ...next];
    const seen = new Set(last.honors.map((honor) => honor.id));
    const merged = {
      ...last,
      honors: [...last.honors, ...first.honors.filter((honor) => !seen.has(honor.id))]
    };
    return [...current.slice(0, -1), merged, ...rest];
  };

  const queryParams = (query: HonorListQueryState, page?: number): SvelteURLSearchParams => {
    const params = new SvelteURLSearchParams();
    if (page !== undefined) params.set("page", String(page));
    if (query.honorType) params.set("honor_type", query.honorType);
    if (query.name) params.set("name", query.name);
    params.set("sort_by", query.sortBy);
    params.set("sort_order", query.sortOrder);
    return params;
  };
  const listHref = (region: string): string => {
    const params = queryParams(data.query);
    params.delete("page");
    const query = params.toString();
    return `${resolve("/honors/[region]", { region })}${query ? `?${query}` : ""}`;
  };
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: listHref(region)
    }))
  );
  const navigateQuery = (overrides: Partial<HonorListQueryState>): void => {
    const query: HonorListQueryState = { ...data.query, ...overrides };
    const params = queryParams(query);
    params.delete("page");
    const queryString = params.toString();
    void goto(`${resolve("/honors/[region]", { region: data.region })}?${queryString}`, {
      reset: false
    });
  };

  $effect(() => {
    const bundle = data.i18nMessages;
    let active = true;
    resolvedMessages = null;
    void Promise.resolve(bundle)
      .then((value) => {
        if (active) resolvedMessages = value;
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  });

  $effect(() => {
    const requestId = ++listRequestId;
    items = [];
    bondsItems = [];
    currentPage = 1;
    hasNext = false;
    isInitialLoading = true;
    isLoadingMore = false;
    initialError = false;
    loadMoreError = false;
    total = null;
    sortOrder = data.query.sortOrder;

    bondsViewData = null;
    void Promise.resolve(data.bondsView)
      .then((viewData) => {
        if (requestId === listRequestId) bondsViewData = viewData;
      })
      .catch(() => {});
    void Promise.resolve(data.catalogue)
      .then((catalogue) => {
        if (requestId !== listRequestId) return;
        items = catalogue.items;
        bondsItems = catalogue.bondsItems;
        currentPage = catalogue.pagination.page;
        hasNext = catalogue.pagination.hasNext;
        availableHonorTypes = catalogue.availableHonorTypes;
        total = catalogue.loadFailed ? null : catalogue.pagination.total;
        initialError = catalogue.loadFailed;
        isInitialLoading = false;
      })
      .catch(() => {
        if (requestId !== listRequestId) return;
        initialError = true;
        isInitialLoading = false;
      });
  });

  const dataHref = (page: number): string => {
    const params = queryParams(data.query, page);
    return `${resolve("/honors/[region]/data", { region: data.region })}?${params.toString()}`;
  };
  const loadNextPage = async (): Promise<void> => {
    if (!browser || isLoadingMore || !hasNext) return;
    const requestId = listRequestId;
    isLoadingMore = true;
    loadMoreError = false;
    try {
      const response = await fetch(dataHref(currentPage + 1));
      if (!response.ok) throw new Error("Honor list request failed.");
      const next = (await response.json()) as {
        items: HonorGroup[];
        bondsItems?: BondsHonorGroup[];
        pagination: { page: number; hasNext: boolean };
      };
      if (requestId !== listRequestId) return;
      const existingIds = new Set(items.map((item) => item.id));
      items = [...items, ...next.items.filter((item) => !existingIds.has(item.id))];
      bondsItems = appendBondsGroups(bondsItems, next.bondsItems ?? []);
      currentPage = next.pagination.page;
      hasNext = next.pagination.hasNext;
    } catch {
      if (requestId === listRequestId) loadMoreError = true;
    } finally {
      if (requestId === listRequestId) isLoadingMore = false;
    }
  };
</script>

<svelte:head
  ><title>{createPageTitle(`${t("navigation.honors")} ${regionLabels[data.region]}`)}</title
  ></svelte:head
>

<HonorCatalogue
  {labels}
  countLabel={totalLabel}
  homeHref={resolve("/")}
  {regions}
  items={isInitialLoading || initialError
    ? []
    : [...items.map(toItem), ...bondsItems.map(toBondsItem)]}
  catalogueKey={`${data.region}:${data.query.honorType ?? "all"}:${data.query.name}:${data.query.sortOrder}`}
  status={isInitialLoading ? "loading" : initialError ? "error" : "ready"}
  query={data.query.name}
  onSearch={(name) => navigateQuery({ name: name.trim() })}
  imageUnavailableLabel={t("imageUnavailable")}
  levelsLabel={t("honor.preview.level")}
  previewLabels={{
    main: t("honor.preview.main"),
    sub: t("honor.preview.sub"),
    lowerLevel: t("honor.preview.lowerLevel"),
    raiseLevel: t("honor.preview.raiseLevel"),
    background: t("honor.style.background"),
    word: t("honor.bonds.word")
  }}
  closeLabel={t("shared.action.close")}
  bondsViewLabels={{
    options: t("honor.bonds.display"),
    word: t("honor.bonds.word"),
    outfit: t("honor.bonds.outfit"),
    swapSides: t("honor.bonds.swapSides")
  }}
  honorTypes={availableHonorTypes}
  selectedHonorType={data.query.honorType}
  categoryLabel={t("honor.categoryLabel")}
  {getHonorTypeLabel}
  onHonorTypeChange={(honorType) => navigateQuery({ honorType, name: "" })}
  {sortOrder}
  sortOrderLabel={t("honor.sortOrder")}
  sortAscendingLabel={t("honor.sortAscending")}
  sortDescendingLabel={t("honor.sortDescending")}
  onSortOrderChange={(next) => navigateQuery({ sortOrder: next })}
  hasNext={!initialError && hasNext}
  {isLoadingMore}
  loadingMoreLabel={isLoadingMore ? t("honor.loadingMore") : t("honor.loadMore")}
  resultsLabel={t("honor.results")}
  loadMoreError={loadMoreError ? t("honor.loadMoreError") : null}
  onLoadMore={() => void loadNextPage()}
  onRetryLoadMore={() => void loadNextPage()}
  onRetry={() => void refreshAll()}
  {resolveAsset}
/>
