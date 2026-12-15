<script lang="ts">
  import "#classic/icons/routes/mysekai.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { getMysekaiMaterialIconURL, getMysekaiToolIconURL } from "#content/lib/assets/index.js";
  import ChipFilterRow from "#classic/components/classic/ChipFilterRow.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicLocalList } from "#classic/components/classic/list-controller.svelte.js";
  import MysekaiTabs from "#classic/components/mysekai/MysekaiTabs.svelte";
  import {
    filterMysekaiShopItems,
    getMysekaiShopLimit,
    mysekaiShopTypes,
    parseMysekaiShopType,
    type MysekaiShopItem,
    type MysekaiShopType
  } from "#content/lib/domain/mysekai.js";
  import { getRewardItemIcon } from "#content/lib/domain/reward-item.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const selectedType = $derived(parseMysekaiShopType(page.url.searchParams.get("type")));
  const name = $derived(page.url.searchParams.get("name")?.trim() ?? "");

  const list = new ClassicLocalList<MysekaiShopItem>({
    source: () => data.items,
    view: (all) => filterMysekaiShopItems(all, selectedType, name),
    pageSize: 24,
    resetKey: () => `${selectedType ?? "all"}:${name}`
  });

  const listHref = (type: MysekaiShopType | null, query: string): string => {
    // A local value built once per call, never mutated reactively.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const params = new URLSearchParams();
    if (type) params.set("type", type);
    if (query) params.set("name", query);
    const search = params.toString();
    return `${resolve("/(classic)/mysekai/shop/[region]", { region: data.region })}${search ? `?${search}` : ""}`;
  };
  const navigate = (type: MysekaiShopType | null, query: string): void => {
    void goto(listHref(type, query), { reset: false });
  };

  const formatNumber = (value: number): string => new Intl.NumberFormat(text.locale).format(value);
  const resourceIcon = (
    resource: MysekaiShopItem["resources"][number] | undefined
  ): string | null => {
    if (resource?.resourceType === "mysekai_material") {
      return getMysekaiMaterialIconURL(resource.assetbundleName);
    }
    if (resource?.resourceType === "mysekai_tool") {
      return getMysekaiToolIconURL(resource.assetbundleName);
    }
    return null;
  };
  const resourceLabel = (resource: MysekaiShopItem["resources"][number]): string => {
    const label = resource.name ?? `#${resource.resourceId ?? "?"}`;
    return resource.resourceQuantity > 1
      ? `${label} ${t("mysekai.quantity").replace("{quantity}", formatNumber(resource.resourceQuantity))}`
      : label;
  };
  const costIcon = (cost: MysekaiShopItem["costs"][number]): string | null =>
    getRewardItemIcon(
      { resourceType: cost.resourceType, resourceId: cost.resourceId ?? null },
      data.region
    )?.src ?? null;
  // A single material links to its material page; tools have no page.
  const materialHref = (item: MysekaiShopItem): string | null => {
    const [resource] = item.resources;
    return item.resources.length === 1 &&
      resource?.resourceType === "mysekai_material" &&
      resource.resourceId
      ? resolve("/(classic)/mysekai/material/[region]/[id]", {
          region: data.region,
          id: String(resource.resourceId)
        })
      : null;
  };
  const limitLabel = (item: MysekaiShopItem): string | null => {
    const limit = getMysekaiShopLimit(item);
    if (limit?.kind === "perPass") {
      return t("mysekai.shop.limitPerPass").replace("{count}", formatNumber(limit.count));
    }
    return limit?.kind === "none" ? t("mysekai.shop.noLimit") : null;
  };

  const typeOptions = $derived(
    mysekaiShopTypes.map((type) => ({ value: type, label: t(`mysekai.shopType.${type}`) }))
  );
  const activeCount = $derived((selectedType ? 1 : 0) + (name ? 1 : 0));
  let filterOpen = $state(false);
  const filterId = "mysekai-shop-filter";

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => name,
    (query) => navigate(selectedType, query)
  );
</script>

{#snippet itemBody(item: MysekaiShopItem)}
  {@const iconSrc = resourceIcon(item.resources[0])}
  {@const limit = limitLabel(item)}
  <span class="flex items-center gap-3 p-4">
    <span class="flex size-16 shrink-0 items-center justify-center">
      {#if iconSrc}
        <img src={iconSrc} alt="" class="size-16 object-contain" loading="lazy" decoding="async" />
      {/if}
    </span>
    <span class="min-w-0 flex-1">
      <span class="cv-subtitle1 block leading-[1.2] wrap-anywhere">
        {item.resources.map(resourceLabel).join(" · ") || `#${item.id}`}
      </span>
      {#if limit}<span class="cv-body2 cv-text-secondary mt-1 block">{limit}</span>{/if}
      {#if item.costs.length > 0}
        <span class="mt-1 flex flex-wrap gap-1">
          {#each item.costs as cost, costIndex (costIndex)}
            {@const src = costIcon(cost)}
            <span class="cv-chip cv-chip--small cv-chip--outlined">
              {#if src}<img {src} alt="" class="cv-chip__avatar object-contain" />{/if}
              <span class="cv-chip__label tabular-nums"
                ><span class="sr-only">{t("mysekai.shop.price")}</span>{formatNumber(
                  cost.quantity
                )}</span
              >
            </span>
          {/each}
        </span>
      {/if}
    </span>
  </span>
{/snippet}

<ClassicPage title={t("mysekai.title")} documentTitle={t("mysekai.shop.documentTitle")}>
  <MysekaiTabs current="shop" region={data.region} />
  <ListToolbar
    search={nameSearch}
    searchLabel={t("mysekai.shop.search")}
    clearLabel={labels.clearSearch}
  >
    {#snippet start()}
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("mysekai.shop.count", { count: list.total })}</span
        >
      {/if}
    {/snippet}
    {#snippet end()}
      <FilterToggleButton
        open={filterOpen}
        onclick={() => (filterOpen = !filterOpen)}
        {activeCount}
        controls={filterId}
        label={labels.filter}
      />
    {/snippet}
  </ListToolbar>
  <FilterPanel open={filterOpen} id={filterId} ariaLabel={labels.filter}>
    <ChipFilterRow
      label={t("mysekai.shopType")}
      options={typeOptions}
      selected={selectedType === null ? [] : [selectedType]}
      ontoggle={(type) => navigate(selectedType === type ? null : type, name)}
    />
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={labels.search}>
        <SearchField
          search={nameSearch}
          label={t("mysekai.shop.search")}
          minWidth="200px"
          clearLabel={labels.clearSearch}
        />
      </FilterRow>
    </div>
    <FilterActions
      active={activeCount > 0}
      onapply={() => (filterOpen = false)}
      onreset={() => navigate(null, "")}
      {labels}
    />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(item) => item.id}
    columns={{ xs: 12, sm: 6, md: 4 }}
    onretry={() => void refreshAll()}
    {labels}
    ariaLabel={t("mysekai.results")}
  >
    {#snippet item(item)}
      {@const href = materialHref(item)}
      {#if href}
        <a {href} class="cv-link-plain block h-full">
          <span class="cv-card block h-full cursor-pointer">{@render itemBody(item)}</span>
        </a>
      {:else}
        <div class="cv-card h-full">{@render itemBody(item)}</div>
      {/if}
    {/snippet}
    {#snippet placeholder()}
      <div class="cv-card flex items-center gap-3 p-4">
        <span class="cv-skeleton cv-skeleton--rectangular block size-16 shrink-0"></span>
        <span class="min-w-0 flex-1">
          <span class="cv-skeleton cv-skeleton--text block w-4/5"></span>
          <span class="cv-skeleton cv-skeleton--text block w-1/2"></span>
        </span>
      </div>
    {/snippet}
  </ClassicListGrid>
</ClassicPage>
