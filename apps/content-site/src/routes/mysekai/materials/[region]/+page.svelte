<script lang="ts">
  import { PlaceholderImage } from "@platform/ui-shell";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import CatalogueFrame from "#lib/components/mission/CatalogueFrame.svelte";
  import { getMysekaiMaterialIconURL } from "#lib/assets/index.js";
  import {
    getMysekaiMaterialRarity,
    getMysekaiMaterialTab,
    mysekaiMaterialTabs,
    type MysekaiMaterial,
    type MysekaiMaterialTab
  } from "#lib/domain/mysekai.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { createStreamedTranslator } from "#lib/i18n/streamed-translator.svelte.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { createListReturn } from "#lib/list-return.svelte.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const i18n = createStreamedTranslator(() => data, ["common", "mysekai"]);
  const t = $derived(i18n.t);
  const tf = $derived(i18n.tf);

  let materials = $state<MysekaiMaterial[] | null>(null);
  let status = $state<"loading" | "error" | "ready">("loading");
  let resultsList = $state<HTMLUListElement | null>(null);
  // Coming back through history shows the materials at once, so the scroll position holds.
  const listReturn = createListReturn<MysekaiMaterial[]>({
    root: () => resultsList,
    spoiler: () => false,
    capture: () =>
      status === "ready" && materials
        ? { itemCount: materials.length, state: $state.snapshot(materials) as MysekaiMaterial[] }
        : null
  });
  $effect(() => {
    // Read before a restore can return, so a later navigation still re-runs this effect.
    const pending = data.materials;
    const restored = listReturn.take();
    if (restored) {
      materials = restored;
      status = "ready";
      return;
    }
    let active = true;
    materials = null;
    status = "loading";
    void pending.then((value) => {
      if (!active) return;
      materials = value;
      status = value ? "ready" : "error";
    });
    return () => {
      active = false;
    };
  });

  const selectedTab = $derived.by((): MysekaiMaterialTab | null => {
    const value = page.url.searchParams.get("type");
    return mysekaiMaterialTabs.find((tab) => tab === value) ?? null;
  });
  const name = $derived(page.url.searchParams.get("name")?.trim() ?? "");
  const visibleMaterials = $derived(
    (materials ?? []).filter(
      (material) =>
        (selectedTab === null ||
          getMysekaiMaterialTab(material.mysekaiMaterialType) === selectedTab) &&
        (name === "" ||
          `${material.name} ${material.pronunciation ?? ""}`
            .toLowerCase()
            .includes(name.toLowerCase()))
    )
  );

  const listHref = (region: string, tab: MysekaiMaterialTab | null, query: string): string => {
    const params = [
      ...(tab ? [`type=${tab}`] : []),
      ...(query ? [`name=${encodeURIComponent(query)}`] : [])
    ].join("&");
    return `${resolve("/mysekai/materials/[region]", { region })}${params ? `?${params}` : ""}`;
  };
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: listHref(region, selectedTab, name)
    }))
  );
  const navigate = (tab: MysekaiMaterialTab | null, query: string): void => {
    void goto(listHref(data.region, tab, query), { reset: false });
  };

  const title = $derived(t("navigation.mysekaiMaterials"));
  const labels = $derived({
    title,
    home: t("shared.shell.home"),
    search: t("mysekai.material.search"),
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
    ...mysekaiMaterialTabs.map((tab) => ({ key: tab, label: t(`mysekai.materialType.${tab}`) }))
  ]);
  const typeTabId = (key: MysekaiMaterialTab | null): string => `material-type-tab-${key ?? "all"}`;
  // Arrow keys, Home, and End choose the neighbouring type at once; the navigation keeps
  // focus, so focus follows the chosen tab.
  const handleTypeKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, tabs.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const next = tabs[nextIndex]!;
    navigate(next.key, name);
    document.getElementById(typeTabId(next.key))?.focus();
  };
  const formatNumber = (value: number): string =>
    new Intl.NumberFormat(data.uiLocale).format(value);
  const countLabel = $derived(
    status === "ready" ? tf("mysekai.material.count", { count: visibleMaterials.length }) : null
  );
  const siteNames = (material: MysekaiMaterial): string =>
    material.sites.map((site) => site.name).join(" · ");

  // Grid and row frame shared by the loaded list and its loading placeholder.
  const MATERIAL_GRID_CLASS = "grid items-stretch gap-3 sm:grid-cols-2 lg:grid-cols-3";
  const MATERIAL_ROW_CLASS =
    "content-card-shell grid h-full min-w-0 grid-cols-[3.5rem_minmax(0,1fr)] items-center gap-3 rounded-2xl p-3";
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
    aria-label={t("mysekai.materialType")}
    class="tabs tabs-border flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle)"
    data-swipe-region-skip
  >
    {#each tabs as tab, index (tab.key ?? "all")}
      {@const active = selectedTab === tab.key}
      <button
        id={typeTabId(tab.key)}
        type="button"
        role="tab"
        aria-selected={active}
        aria-controls="material-results"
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

<CatalogueFrame
  {labels}
  homeHref={resolve("/")}
  {regions}
  {status}
  empty={status === "ready" && visibleMaterials.length === 0}
  query={name}
  resetKey={`${data.region}:${selectedTab ?? "all"}`}
  {pageIdentity}
  resultsId="material-results"
  resultsLabelledBy={typeTabId(selectedTab)}
  onSearch={(query) => navigate(selectedTab, query)}
  onRetry={() => void refreshAll()}
>
  {#snippet loadingPlaceholder()}
    <!-- Same rows as the loaded list: the icon box beside the name and the sites line. -->
    <div class={MATERIAL_GRID_CLASS}>
      {#each Array.from({ length: 12 }) as _, index (index)}
        <div class={MATERIAL_ROW_CLASS}>
          <div class="skeleton size-14 rounded-xl"></div>
          <div class="min-w-0 space-y-1.5">
            <div class="skeleton h-5 w-3/4 rounded"></div>
            <div class="skeleton h-3 w-1/2 rounded"></div>
          </div>
        </div>
      {/each}
    </div>
  {/snippet}
  <ul bind:this={resultsList} class={MATERIAL_GRID_CLASS}>
    {#each visibleMaterials as material (material.id)}
      {@const iconSrc = getMysekaiMaterialIconURL(material.iconAssetbundleName)}
      {@const rarity = getMysekaiMaterialRarity(material.mysekaiMaterialRarityType)}
      {@const sites = siteNames(material)}
      <li class="min-w-0">
        <a
          href={resolve("/mysekai/material/[region]/[id]", {
            region: data.region,
            id: String(material.id)
          })}
          class="{MATERIAL_ROW_CLASS} outline-none transition-[transform,border-color,background-color] duration-180 hover-lift hover:border-primary/35 hover:bg-(--archive-surface-raised) focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
        >
          <span
            class="relative flex size-14 items-center justify-center overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
          >
            {#if iconSrc}
              <PlaceholderImage
                placeholder="parent"
                src={iconSrc}
                alt=""
                class="size-12 object-contain"
                loading="lazy"
                decoding="async"
                onerror={(event) => ((event.currentTarget as HTMLImageElement).hidden = true)}
              />
            {/if}
          </span>
          <span class="min-w-0">
            <span class="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-0.5">
              <span class="min-w-0 text-sm font-semibold wrap-anywhere text-(--archive-text-strong)"
                >{material.name}</span
              >
              {#if rarity !== null}
                <span
                  class="shrink-0 rounded-full bg-(--archive-surface-sunken) px-2 py-px text-xs font-bold whitespace-nowrap text-(--archive-text-muted) tabular-nums"
                  >{`${t("shared.game.rarity")} ${formatNumber(rarity)}`}</span
                >
              {/if}
            </span>
            {#if sites}
              <span class="mt-0.5 block truncate text-xs text-(--archive-text-muted)" title={sites}
                >{sites}</span
              >
            {/if}
          </span>
        </a>
      </li>
    {/each}
  </ul>
</CatalogueFrame>
