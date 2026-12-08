<script lang="ts">
  import { PlaceholderImage } from "@platform/ui-shell";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import CatalogueFrame from "#lib/components/mission/CatalogueFrame.svelte";
  import { getMysekaiMaterialIconURL, getMysekaiToolIconURL } from "#lib/assets/index.js";
  import {
    filterMysekaiShopItems,
    getMysekaiShopLimit,
    mysekaiShopTypes,
    parseMysekaiShopType,
    type MysekaiShopItem,
    type MysekaiShopType
  } from "#lib/domain/mysekai.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { getRewardItemIcon } from "#lib/domain/reward-item.js";
  import { createStreamedTranslator } from "#lib/i18n/streamed-translator.svelte.js";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const i18n = createStreamedTranslator(() => data, ["common", "mysekai"]);
  const t = $derived(i18n.t);
  const tf = $derived(i18n.tf);

  let items = $state<MysekaiShopItem[] | null>(null);
  let status = $state<"loading" | "error" | "ready">("loading");
  $effect(() => {
    let active = true;
    items = null;
    status = "loading";
    void data.items.then((value) => {
      if (!active) return;
      items = value;
      status = value ? "ready" : "error";
    });
    return () => {
      active = false;
    };
  });

  const selectedType = $derived(parseMysekaiShopType(page.url.searchParams.get("type")));
  const name = $derived(page.url.searchParams.get("name")?.trim() ?? "");
  const visibleItems = $derived(filterMysekaiShopItems(items ?? [], selectedType, name));

  const listHref = (region: string, type: MysekaiShopType | null, query: string): string => {
    const params = [
      ...(type ? [`type=${type}`] : []),
      ...(query ? [`name=${encodeURIComponent(query)}`] : [])
    ].join("&");
    return `${resolve("/mysekai/shop/[region]", { region })}${params ? `?${params}` : ""}`;
  };
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: listHref(region, selectedType, name)
    }))
  );
  const navigate = (type: MysekaiShopType | null, query: string): void => {
    void goto(listHref(data.region, type, query), { reset: false });
  };

  const formatNumber = (value: number): string =>
    new Intl.NumberFormat(data.uiLocale).format(value);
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
      ? resolve("/mysekai/material/[region]/[id]", {
          region: data.region,
          id: String(resource.resourceId)
        })
      : null;
  };
  const hideBrokenImage = (event: Event): void => {
    (event.currentTarget as HTMLImageElement).hidden = true;
  };

  const title = $derived(t("navigation.mysekaiShop"));
  const labels = $derived({
    title,
    home: t("shared.shell.home"),
    search: t("mysekai.shop.search"),
    searchAction: t("mysekai.searchAction"),
    loading: t("mysekai.loading"),
    empty: t("mysekai.empty"),
    error: t("mysekai.error"),
    retry: t("shared.action.tryAgain"),
    previous: "",
    next: ""
  });
  const tabs = $derived([
    { key: null, label: t("mysekai.all") },
    ...mysekaiShopTypes.map((type) => ({ key: type, label: t(`mysekai.shopType.${type}`) }))
  ]);
  const typeTabId = (key: MysekaiShopType | null): string => `shop-type-tab-${key ?? "all"}`;
  // Arrow keys, Home, and End choose the neighbouring section at once; the navigation keeps
  // focus, so focus follows the chosen tab.
  const handleTypeKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, tabs.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const next = tabs[nextIndex]!;
    navigate(next.key, name);
    document.getElementById(typeTabId(next.key))?.focus();
  };
  const countLabel = $derived(
    status === "ready" ? tf("mysekai.shop.count", { count: visibleItems.length }) : null
  );
  const limitLabel = (item: MysekaiShopItem): string | null => {
    const limit = getMysekaiShopLimit(item);
    if (limit?.kind === "perPass") {
      return t("mysekai.shop.limitPerPass").replace("{count}", formatNumber(limit.count));
    }
    return limit?.kind === "none" ? t("mysekai.shop.noLimit", "No purchase limit") : null;
  };
  const cardClass =
    "content-card-shell grid h-full min-w-0 grid-cols-[3.25rem_minmax(0,1fr)_auto] items-center gap-3 rounded-2xl p-3";
</script>

<svelte:head><title>{createPageTitle(`${title} ${regionLabels[data.region]}`)}</title></svelte:head>

{#snippet pageIdentity()}
  <div class="flex flex-col gap-1">
    <h1 class="text-2xl font-bold text-(--archive-text-strong)">{title}</h1>
    {#if countLabel}
      <p class="text-sm text-(--archive-text-muted) tabular-nums">{countLabel}</p>
    {/if}
  </div>
  <div
    role="tablist"
    aria-label={t("mysekai.shopType")}
    class="tabs tabs-border flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle)"
    data-swipe-region-skip
  >
    {#each tabs as tab, index (tab.key ?? "all")}
      {@const active = selectedType === tab.key}
      <button
        id={typeTabId(tab.key)}
        type="button"
        role="tab"
        aria-selected={active}
        aria-controls="shop-results"
        tabindex={active ? 0 : -1}
        class={`tab min-h-11 shrink-0 px-4 font-semibold ${active ? "tab-active text-(--archive-text-strong)" : "text-(--archive-text-muted)"}`}
        onclick={() => navigate(tab.key, name)}
        onkeydown={(event) => handleTypeKeydown(event, index)}
      >
        {tab.label}
      </button>
    {/each}
  </div>
{/snippet}

{#snippet itemBody(item: MysekaiShopItem)}
  {@const iconSrc = resourceIcon(item.resources[0])}
  {@const limit = limitLabel(item)}
  <span
    class="relative flex size-13 items-center justify-center overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
  >
    {#if iconSrc}
      <PlaceholderImage
        placeholder="parent"
        src={iconSrc}
        alt=""
        class="size-11 object-contain"
        loading="lazy"
        decoding="async"
        onerror={hideBrokenImage}
      />
    {/if}
  </span>
  <span class="min-w-0">
    <span class="block text-sm font-semibold wrap-anywhere text-(--archive-text-strong)">
      {item.resources.map(resourceLabel).join(" · ") || `#${item.id}`}
    </span>
    {#if limit}
      <span class="mt-0.5 block text-xs text-(--archive-text-muted)">{limit}</span>
    {/if}
  </span>
  {#if item.costs.length > 0}
    <span class="flex flex-col items-end gap-1">
      {#each item.costs as cost, costIndex (costIndex)}
        {@const src = costIcon(cost)}
        <span
          class="inline-flex items-center gap-1.5 rounded-full bg-(--archive-surface-sunken) py-0.5 ps-0.5 pe-2.5 text-xs font-bold whitespace-nowrap text-(--archive-text-strong) tabular-nums"
        >
          <span class="sr-only">{t("mysekai.shop.price")}</span>
          <span class="flex size-5.5 items-center justify-center">
            {#if src}
              <img
                {src}
                alt=""
                class="size-5.5 object-contain"
                loading="lazy"
                decoding="async"
                onerror={hideBrokenImage}
              />
            {/if}
          </span>
          {formatNumber(cost.quantity)}
        </span>
      {/each}
    </span>
  {/if}
{/snippet}

<CatalogueFrame
  {labels}
  homeHref={resolve("/")}
  {regions}
  {status}
  empty={status === "ready" && visibleItems.length === 0}
  query={name}
  resetKey={`${data.region}:${selectedType ?? "all"}`}
  {pageIdentity}
  resultsId="shop-results"
  resultsLabelledBy={typeTabId(selectedType)}
  onSearch={(query) => navigate(selectedType, query)}
  onRetry={() => void refreshAll()}
>
  {#snippet loadingPlaceholder()}
    <!-- Same rows as the loaded list: the item icon, its name and limit, and the price. -->
    <div class="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
      {#each Array.from({ length: 12 }) as _, index (index)}
        <div class={cardClass}>
          <div class="skeleton size-13 rounded-xl"></div>
          <div class="min-w-0 space-y-1.5">
            <div class="skeleton h-5 w-3/4 rounded"></div>
            <div class="skeleton h-3 w-1/2 rounded"></div>
          </div>
          <div class="skeleton h-6.5 w-16 rounded-full"></div>
        </div>
      {/each}
    </div>
  {/snippet}
  <ul class="grid items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
    {#each visibleItems as item (item.id)}
      {@const href = materialHref(item)}
      <li class="min-w-0">
        {#if href}
          <a
            {href}
            class="{cardClass} outline-none transition-[transform,border-color,background-color] duration-180 hover-lift hover:border-primary/35 hover:bg-(--archive-surface-raised) focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
          >
            {@render itemBody(item)}
          </a>
        {:else}
          <div class={cardClass}>{@render itemBody(item)}</div>
        {/if}
      </li>
    {/each}
  </ul>
</CatalogueFrame>
