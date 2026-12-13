<script lang="ts">
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { getCostumeThumbnailURL } from "#lib/assets/index.js";
  import CostumeTile from "#lib/components/costume/CostumeTile.svelte";
  import CatalogueFrame from "#lib/components/mission/CatalogueFrame.svelte";
  import MysekaiLoadMore from "#lib/components/mysekai/MysekaiLoadMore.svelte";
  import ListPager from "#lib/components/shared/ListPager.svelte";
  import CharacterChipRow from "#lib/components/shared/CharacterChipRow.svelte";
  import ListToolbarButton from "#lib/components/shared/ListToolbarButton.svelte";
  import {
    costumeRarities,
    getCostumeWearers,
    toCostumeSearchParams,
    type CostumeListQuery,
    type CostumeOutfit
  } from "#lib/domain/costume.js";
  import type { MissionCharacterOption } from "#lib/domain/mission.js";
  import { regionLabels, supportedRegions } from "#lib/domain/regions.js";
  import { createStreamedTranslator } from "#lib/i18n/streamed-translator.svelte.js";
  import { fetchPagedResult, PagedList, type PagedListSnapshot } from "#lib/paged-list.svelte.js";
  import { createListPaging } from "#lib/list-paging.svelte.js";
  import { withListPage } from "#lib/list-paging.js";
  import { createListReturn } from "#lib/list-return.svelte.js";
  import { untrack } from "svelte";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const i18n = createStreamedTranslator(() => data, ["common", "costume"]);
  const t = $derived(i18n.t);
  const tf = $derived(i18n.tf);

  const list = new PagedList<CostumeOutfit>((outfit) => outfit.id ?? 0);
  // Scrolling loads more items into one list; page mode shows one numbered page (?page=N).
  const paging = createListPaging({
    pageHref: (pageNumber) => withListPage(listPath(data.region, data.query), pageNumber),
    scrollHref: () => listPath(data.region, data.query)
  });

  type CharacterOptionsState = {
    status: "loading" | "ready" | "error";
    items: MissionCharacterOption[];
  };
  let characterOptions = $state<CharacterOptionsState>({ status: "loading", items: [] });
  $effect(() => {
    let active = true;
    characterOptions = { status: "loading", items: [] };
    void Promise.resolve(data.characters).then((items) => {
      if (!active) return;
      characterOptions = items ? { status: "ready", items } : { status: "error", items: [] };
    });
    return () => {
      active = false;
    };
  });

  // The streamed first page carries the total for the current filters; it stays hidden
  // until that page arrives and when the API leaves it out.
  let total = $state<number | null>(null);
  let resultsList = $state<HTMLUListElement | null>(null);
  // Coming back through history shows the loaded pages as they were left.
  const listReturn = createListReturn<{
    list: PagedListSnapshot<CostumeOutfit>;
    total: number | null;
  }>({
    root: () => resultsList,
    spoiler: () => data.query.spoiler,
    capture: () => {
      const snapshot = list.snapshot();
      return snapshot
        ? { itemCount: snapshot.items.length, state: { list: snapshot, total } }
        : null;
    }
  });
  $effect(() => {
    const catalogue = Promise.resolve(data.catalogue);
    const restored = listReturn.take();
    if (restored) {
      untrack(() => {
        list.restore(restored.list);
        total = restored.total;
      });
      return;
    }
    list.reset(catalogue);
    let active = true;
    total = null;
    void catalogue.then((result) => {
      if (active) total = result?.pagination.total ?? null;
    });
    return () => {
      active = false;
    };
  });

  const title = $derived(t("navigation.costumes"));
  const labels = $derived({
    title,
    home: t("shared.shell.home"),
    search: t("costume.search"),
    searchAction: t("costume.searchAction"),
    loading: t("costume.loading"),
    empty: t("costume.empty"),
    error: t("costume.error"),
    retry: t("shared.action.tryAgain"),
    previous: "",
    next: ""
  });

  const listPath = (region: string, query: CostumeListQuery): string => {
    const search = toCostumeSearchParams(query).toString();
    return `${resolve("/costumes/[region]", { region })}${search ? `?${search}` : ""}`;
  };
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: listPath(region, data.query)
    }))
  );
  const navigateQuery = (overrides: Partial<CostumeListQuery>): void => {
    void goto(listPath(data.region, { ...data.query, ...overrides }), { reset: false });
  };
  const loadMore = (): void => {
    void list.loadMore((page) =>
      fetchPagedResult<CostumeOutfit>(
        `${resolve("/costumes/[region]/data", { region: data.region })}?${toCostumeSearchParams(data.query, page).toString()}`
      )
    );
  };

  const countLabel = $derived(total === null ? null : tf("costume.count", { count: total }));
  const characterNames = $derived(
    new Map(characterOptions.items.map((character) => [character.id, character.name]))
  );
  const characterChips = $derived(
    characterOptions.items.map((character) => ({
      id: character.id,
      characterId: character.id,
      name: character.name
    }))
  );
  // One wearer reads as that character's outfit; more read as a count.
  const wearerLabel = (outfit: CostumeOutfit): string | null => {
    const wearers = getCostumeWearers(outfit.characterIds);
    if (wearers.total === 0) return null;
    const onlyName = wearers.total === 1 ? characterNames.get(wearers.shown[0]!) : undefined;
    return onlyName
      ? t("costume.wearerOnly", "{name} only").replace("{name}", onlyName)
      : t("costume.wearerCount", "Worn by {count}").replace(
          "{count}",
          new Intl.NumberFormat(data.uiLocale).format(wearers.total)
        );
  };
  const sortLabel = $derived(
    `${t("costume.sortOrder")}: ${data.query.sortOrder === "asc" ? t("costume.sortDescending") : t("costume.sortAscending")}`
  );
  const catalogueKey = $derived(`${data.region}:${toCostumeSearchParams(data.query)}`);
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
  <div class="flex min-w-0 flex-wrap items-center gap-2" data-swipe-region-skip>
    <select
      class="select min-h-11 w-auto min-w-0 bg-(--archive-surface-default)"
      aria-label={t("shared.game.rarity")}
      title={t("shared.game.rarity")}
      value={data.query.rarity ?? ""}
      onchange={(event) =>
        navigateQuery({
          rarity: costumeRarities.find((value) => value === event.currentTarget.value) ?? null
        })}
    >
      <option value="">{t("costume.rarityAll", "All rarities")}</option>
      {#each costumeRarities as rarity (rarity)}
        <option value={rarity}>{t(`costume.rarity.${rarity}`)}</option>
      {/each}
    </select>
    <div class="join shrink-0" role="group" aria-label={t("costume.sortOrder")}>
      <ListToolbarButton
        icon="mdi:numeric"
        label={t("costume.sortOrder")}
        ariaLabel={sortLabel}
        title={sortLabel}
        sortIndicatorIcon={data.query.sortOrder === "asc" ? "mdi:arrow-up" : "mdi:arrow-down"}
        class="join-item btn-primary"
        onclick={() =>
          navigateQuery({ sortOrder: data.query.sortOrder === "asc" ? "desc" : "asc" })}
      />
    </div>
    <ListToolbarButton
      icon="mdi:book-open-page-variant-outline"
      label={tf("listPagingPages", {})}
      pressed={paging.pages}
      class={paging.pages ? "btn-primary" : "btn-outline border-primary text-primary"}
      onclick={paging.toggle}
    />
  </div>
{/snippet}

{#snippet filters()}
  <CharacterChipRow
    headingId="costume-characters"
    heading={t("shared.game.character")}
    characters={characterChips}
    selectedId={data.query.characterId}
    allLabel={t("costume.characterAll")}
    status={characterOptions.status}
    loadingLabel={t("costume.charactersLoading", "Loading characters...")}
    errorLabel={t("costume.charactersError", "The character list could not be loaded.")}
    retryLabel={t("shared.action.tryAgain")}
    onSelect={(characterId) => navigateQuery({ characterId })}
    onRetry={() => void refreshAll()}
  />
{/snippet}

<CatalogueFrame
  {labels}
  homeHref={resolve("/")}
  {regions}
  status={list.status}
  empty={list.status === "ready" && list.items.length === 0}
  query={data.query.name}
  resetKey={catalogueKey}
  {pageIdentity}
  {controls}
  {filters}
  inlineSearch
  resultsLabel={t("costume.results")}
  onSearch={(name) => navigateQuery({ name })}
  onRetry={() => void refreshAll()}
>
  {#snippet loadingPlaceholder()}
    <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-6">
      {#each Array.from({ length: 12 }) as _, index (index)}
        <div class="content-card-shell rounded-2xl p-2 sm:p-2.5">
          <div class="skeleton aspect-square w-full rounded-xl"></div>
          <div class="skeleton mt-2 h-4 w-3/4 rounded"></div>
          <div class="skeleton mt-2 h-7 w-1/2 rounded-full"></div>
        </div>
      {/each}
    </div>
  {/snippet}
  <ul
    bind:this={resultsList}
    class="grid grid-cols-2 items-stretch gap-2 sm:grid-cols-3 sm:gap-3 md:grid-cols-4 lg:grid-cols-6"
  >
    {#each list.items as outfit (outfit.id)}
      <li class="min-w-0">
        <CostumeTile
          href={resolve("/costume/[region]/[id]", {
            region: data.region,
            id: String(outfit.id)
          })}
          name={outfit.name ?? String(outfit.id)}
          imageSrc={getCostumeThumbnailURL(outfit.thumbnailAssetbundleName, data.region)}
          imageUnavailableLabel={t("imageUnavailable")}
          wearers={getCostumeWearers(outfit.characterIds)}
          wearerLabel={wearerLabel(outfit)}
          characterName={(characterId) => characterNames.get(characterId) ?? ""}
          badge={outfit.rarity === "rare" ? t("costume.rarity.rare") : null}
        />
      </li>
    {/each}
  </ul>
  {#if paging.pages}
    {#if list.status === "ready" && (list.items.length > 0 || list.page > 1)}
      <ListPager
        class="mt-5"
        page={list.page}
        totalPages={list.totalPages}
        hasNext={list.hasNext}
        hrefFor={(pageNumber) => withListPage(listPath(data.region, data.query), pageNumber)}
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
  {:else}
    <MysekaiLoadMore
      hasNext={list.hasNext}
      isLoading={list.isLoadingMore}
      error={list.loadMoreError}
      loadingLabel={t("costume.loadingMore")}
      idleLabel={t("costume.loadMore")}
      errorLabel={t("costume.loadMoreError")}
      retryLabel={t("shared.action.tryAgain")}
      onLoadMore={loadMore}
    />
  {/if}
</CatalogueFrame>
