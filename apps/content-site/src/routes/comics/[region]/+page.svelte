<script lang="ts">
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { getComicImageURL } from "#lib/assets/index.js";
  import ComicPreviewDialog from "#lib/components/comic/ComicPreviewDialog.svelte";
  import ComicTile from "#lib/components/comic/ComicTile.svelte";
  import CatalogueFrame from "#lib/components/mission/CatalogueFrame.svelte";
  import ListToolbarButton from "#lib/components/shared/ListToolbarButton.svelte";
  import {
    filterComicsByTitle,
    parseComicSortOrder,
    sortComicsById,
    toComicSearchParams,
    type ComicItem,
    type ComicSortOrder
  } from "#lib/domain/comic.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { createStreamedTranslator } from "#lib/i18n/streamed-translator.svelte.js";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const i18n = createStreamedTranslator(() => data, ["common", "comic"]);
  const t = $derived(i18n.t);

  let comics = $state<ComicItem[]>([]);
  let status = $state<"loading" | "error" | "ready">("loading");
  $effect(() => {
    let active = true;
    status = "loading";
    void data.comics.then((value) => {
      if (!active) return;
      comics = value ?? [];
      status = value ? "ready" : "error";
    });
    return () => {
      active = false;
    };
  });

  const name = $derived(page.url.searchParams.get("name")?.trim() ?? "");
  const sortOrder = $derived(parseComicSortOrder(page.url.searchParams.get("sort_order")));
  const visibleComics = $derived(sortComicsById(filterComicsByTitle(comics, name), sortOrder));

  const listHref = (region: string, query: string, order: ComicSortOrder): string => {
    const search = toComicSearchParams(query, order).toString();
    return `${resolve("/comics/[region]", { region })}${search ? `?${search}` : ""}`;
  };
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: listHref(region, name, sortOrder)
    }))
  );
  const countLabel = $derived(
    status === "ready"
      ? t("comic.count", "{count} comics").replace(
          "{count}",
          new Intl.NumberFormat(data.uiLocale).format(visibleComics.length)
        )
      : null
  );
  const sortLabel = $derived(
    `${t("comic.sortOrder", "Episode order")}: ${
      sortOrder === "asc"
        ? t("comic.sortDescending", "Descending")
        : t("comic.sortAscending", "Ascending")
    }`
  );

  const title = $derived(t("navigation.comics"));
  const labels = $derived({
    title,
    home: t("home"),
    search: t("comic.search"),
    searchAction: t("comic.searchAction"),
    loading: t("comic.loading"),
    empty: t("comic.empty"),
    error: t("comic.error"),
    retry: t("comic.retry"),
    previous: "",
    next: ""
  });

  let preview: ComicPreviewDialog | undefined = $state();
</script>

<svelte:head><title>{createPageTitle(`${title} ${regionLabels[data.region]}`)}</title></svelte:head>

{#snippet pageIdentity()}
  <div class="flex flex-col gap-1">
    <h1 class="text-2xl font-bold text-(--archive-text-strong)">{title}</h1>
    {#if countLabel}
      <p class="text-sm text-(--archive-text-muted) tabular-nums">{countLabel}</p>
    {/if}
  </div>
{/snippet}

{#snippet controls()}
  <div class="join shrink-0" role="group" aria-label={t("comic.sortOrder", "Episode order")}>
    <ListToolbarButton
      icon="mdi:numeric"
      label={t("comic.sortOrder", "Episode order")}
      ariaLabel={sortLabel}
      title={sortLabel}
      sortIndicatorIcon={sortOrder === "asc" ? "mdi:arrow-up" : "mdi:arrow-down"}
      class="join-item btn-primary size-11"
      onclick={() =>
        void goto(listHref(data.region, name, sortOrder === "asc" ? "desc" : "asc"), {
          reset: false
        })}
    />
  </div>
{/snippet}

<CatalogueFrame
  {labels}
  homeHref={resolve("/")}
  {regions}
  {status}
  empty={status === "ready" && visibleComics.length === 0}
  query={name}
  resetKey={data.region}
  {pageIdentity}
  {controls}
  inlineSearch
  resultsLabel={t("comic.results")}
  onSearch={(query) => void goto(listHref(data.region, query, sortOrder), { reset: false })}
  onRetry={() => void refreshAll()}
>
  {#snippet loadingPlaceholder()}
    <div class="grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
      {#each Array.from({ length: 12 }) as _, index (index)}
        <div class="content-card-shell rounded-2xl p-2 sm:p-3">
          <div class="aspect-644/478 w-full rounded-xl bg-(--archive-surface-sunken)"></div>
          <div class="mt-2 h-4 w-3/4 rounded bg-(--archive-surface-sunken)"></div>
          <div class="mt-1.5 h-3 w-1/4 rounded bg-(--archive-surface-sunken)"></div>
        </div>
      {/each}
    </div>
  {/snippet}
  <ul class="grid grid-cols-2 items-stretch gap-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4">
    {#each visibleComics as comic (comic.id)}
      <li class="min-w-0">
        <ComicTile
          {comic}
          imageSrc={getComicImageURL(comic.assetbundleName, data.region)}
          imageUnavailableLabel={t("imageUnavailable")}
          onOpen={(trigger) => void preview?.show(comic, trigger)}
        />
      </li>
    {/each}
  </ul>
</CatalogueFrame>

<ComicPreviewDialog
  bind:this={preview}
  catalogueKey={`${data.region}:${name}:${sortOrder}`}
  region={data.region}
  comics={visibleComics}
  {t}
/>
