<script lang="ts">
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import CatalogueFrame from "#lib/components/mission/CatalogueFrame.svelte";
  import CharacterChipRow from "#lib/components/shared/CharacterChipRow.svelte";
  import ListToolbarButton from "#lib/components/shared/ListToolbarButton.svelte";
  import MysekaiFixtureTile from "#lib/components/mysekai/MysekaiFixtureTile.svelte";
  import MysekaiLoadMore from "#lib/components/mysekai/MysekaiLoadMore.svelte";
  import ListPager from "#lib/components/shared/ListPager.svelte";
  import { getMysekaiFixtureThumbnailURL } from "#lib/assets/index.js";
  import {
    getMysekaiFixtureTagsOfType,
    toMysekaiFixtureSearchParams,
    type MysekaiFixture,
    type MysekaiFixtureFilters,
    type MysekaiFixtureListQuery
  } from "#lib/domain/mysekai.js";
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
  const i18n = createStreamedTranslator(() => data, ["common", "mysekai"]);
  const t = $derived(i18n.t);
  const tf = $derived(i18n.tf);

  const list = new PagedList<MysekaiFixture>((fixture) => fixture.id);
  // Scrolling loads more items into one list; page mode shows one numbered page (?page=N).
  const paging = createListPaging({
    pageHref: (pageNumber) => withListPage(listPath(data.region, data.query), pageNumber),
    scrollHref: () => listPath(data.region, data.query)
  });
  let filters = $state<MysekaiFixtureFilters | null>(null);
  let filtersRegion: string | null = null;
  // False until the region's filters first resolve, so the character row can hold its place.
  let filtersLoaded = $state(false);

  // A new query reloads the filters too; keep the current ones until then unless the
  // region changed, so the selects do not flicker.
  $effect(() => {
    const region = data.region;
    let active = true;
    if (filtersRegion !== region) {
      filters = null;
      filtersLoaded = false;
    }
    void Promise.resolve(data.filters).then((value) => {
      if (!active) return;
      filters = value;
      filtersRegion = region;
      filtersLoaded = true;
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
    list: PagedListSnapshot<MysekaiFixture>;
    total: number | null;
  }>({
    root: () => resultsList,
    spoiler: () => false,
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

  const title = $derived(t("navigation.mysekaiFixtures"));
  const labels = $derived({
    title,
    home: t("shared.shell.home"),
    search: t("mysekai.fixture.search"),
    searchAction: t("mysekai.searchAction"),
    loading: t("mysekai.loading"),
    empty: t("mysekai.empty"),
    error: t("mysekai.error"),
    retry: t("shared.action.tryAgain"),
    previous: "",
    next: ""
  });

  const listPath = (region: string, query: MysekaiFixtureListQuery): string => {
    const search = toMysekaiFixtureSearchParams(query).toString();
    return `${resolve("/mysekai/fixtures/[region]", { region })}${search ? `?${search}` : ""}`;
  };
  const regions = $derived(
    supportedRegions.map((region) => ({
      key: region,
      label: regionLabels[region],
      active: region === data.region,
      href: listPath(region, data.query)
    }))
  );
  const navigateQuery = (overrides: Partial<MysekaiFixtureListQuery>): void => {
    void goto(listPath(data.region, { ...data.query, ...overrides }), {
      reset: false
    });
  };
  const loadMore = (): void => {
    void list.loadMore((page) =>
      fetchPagedResult<MysekaiFixture>(
        `${resolve("/mysekai/fixtures/[region]/data", { region: data.region })}?${toMysekaiFixtureSearchParams(data.query, page).toString()}`
      )
    );
  };

  const selectedMainGenre = $derived(
    filters?.mainGenres.find((genre) => genre.id === data.query.mainGenreId) ?? null
  );
  const seriesTags = $derived(filters ? getMysekaiFixtureTagsOfType(filters.tags, "series") : []);
  const unitTags = $derived(filters ? getMysekaiFixtureTagsOfType(filters.tags, "unit") : []);
  const characterTags = $derived(
    filters ? getMysekaiFixtureTagsOfType(filters.tags, "game_character") : []
  );
  // Character tags name a game character through their external ID.
  const characterChips = $derived(
    characterTags.map((tag) => ({
      id: tag.id,
      characterId: tag.externalId ?? null,
      name: tag.name
    }))
  );
  const countLabel = $derived(
    total === null ? null : tf("mysekai.fixture.count", { count: total })
  );
  const genreNames = $derived(
    new Map(
      (filters?.mainGenres ?? []).flatMap((genre) => [
        [`main:${genre.id}`, genre.name],
        ...genre.subGenres.map((sub) => [`sub:${sub.id}`, sub.name] as const)
      ])
    )
  );
  const genreLabel = (fixture: MysekaiFixture): string | null =>
    (fixture.mysekaiFixtureSubGenreId === undefined
      ? undefined
      : genreNames.get(`sub:${fixture.mysekaiFixtureSubGenreId}`)) ??
    (fixture.mysekaiFixtureMainGenreId === undefined
      ? undefined
      : genreNames.get(`main:${fixture.mysekaiFixtureMainGenreId}`)) ??
    null;
  const parseSelectedId = (value: string): number | null => (value ? Number(value) : null);
  const sortLabel = $derived(
    `${t("mysekai.sortOrder")}: ${data.query.sortOrder === "asc" ? t("mysekai.sortDescending") : t("mysekai.sortAscending")}`
  );
  const catalogueKey = $derived(`${data.region}:${toMysekaiFixtureSearchParams(data.query)}`);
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

<!-- A compact select named by its label; its first option clears the filter. -->
{#snippet filterSelect(
  label: string,
  allLabel: string,
  value: number | null,
  options: { id: number; name: string }[],
  onChange: (id: number | null) => void
)}
  <select
    class="select min-h-11 w-full min-w-0 bg-(--archive-surface-default) sm:w-44"
    aria-label={label}
    title={label}
    value={value === null ? "" : String(value)}
    disabled={options.length === 0}
    onchange={(event) => onChange(parseSelectedId(event.currentTarget.value))}
  >
    <option value="">{allLabel}</option>
    {#each options as option (option.id)}
      <option value={String(option.id)}>{option.name}</option>
    {/each}
  </select>
{/snippet}

{#snippet controls()}
  <div
    class="grid min-w-0 flex-1 grid-cols-2 items-center gap-2 sm:flex sm:flex-wrap"
    data-swipe-region-skip
  >
    {@render filterSelect(
      t("mysekai.genre"),
      t("mysekai.genreAll", "All genres"),
      data.query.mainGenreId,
      filters?.mainGenres ?? [],
      (mainGenreId) => navigateQuery({ mainGenreId, subGenreId: null })
    )}
    {@render filterSelect(
      t("mysekai.subGenre"),
      t("mysekai.subGenreAll", "All sub-genres"),
      data.query.subGenreId,
      selectedMainGenre?.subGenres ?? [],
      (subGenreId) => navigateQuery({ subGenreId })
    )}
    {@render filterSelect(
      t("mysekai.series"),
      t("mysekai.seriesAll", "All series"),
      data.query.seriesTagId,
      seriesTags,
      (seriesTagId) => navigateQuery({ seriesTagId })
    )}
    {@render filterSelect(
      t("shared.game.unit"),
      t("mysekai.unitAll", "All units"),
      data.query.unitTagId,
      unitTags,
      (unitTagId) => navigateQuery({ unitTagId })
    )}
  </div>
  <div class="flex shrink-0 items-center gap-2" data-swipe-region-skip>
    <div class="join shrink-0" role="group" aria-label={t("mysekai.sortOrder")}>
      <ListToolbarButton
        icon="mdi:numeric"
        label={t("mysekai.sortOrder")}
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

{#snippet characterFilter()}
  <CharacterChipRow
    headingId="fixture-characters"
    heading={t("shared.game.character")}
    characters={characterChips}
    selectedId={data.query.characterTagId}
    allLabel={t("mysekai.characterAll", "All characters")}
    status={filtersLoaded ? "ready" : "loading"}
    loadingLabel={t("mysekai.loading")}
    onSelect={(characterTagId) => navigateQuery({ characterTagId })}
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
  filters={!filtersLoaded || characterChips.length > 0 ? characterFilter : undefined}
  resultsLabel={t("mysekai.results")}
  onSearch={(name) => navigateQuery({ name })}
  onRetry={() => void refreshAll()}
>
  {#snippet loadingPlaceholder()}
    <div class="grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
      {#each Array.from({ length: 12 }) as _, index (index)}
        <div class="content-card-shell rounded-xl p-1.5 sm:p-2">
          <div class="skeleton aspect-square w-full rounded-lg"></div>
          <div class="skeleton mt-1.5 h-3 w-3/4 rounded"></div>
          <div class="skeleton mt-1 h-3 w-1/2 rounded"></div>
        </div>
      {/each}
    </div>
  {/snippet}
  <ul
    bind:this={resultsList}
    class="grid grid-cols-3 items-stretch gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6"
  >
    {#each list.items as fixture (fixture.id)}
      <li class="min-w-0">
        <MysekaiFixtureTile
          href={resolve("/mysekai/fixture/[region]/[id]", {
            region: data.region,
            id: String(fixture.id)
          })}
          name={fixture.name}
          imageSrc={getMysekaiFixtureThumbnailURL(fixture)}
          imageUnavailableLabel={t("imageUnavailable")}
          meta={genreLabel(fixture)}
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
      loadingLabel={t("mysekai.loadingMore")}
      idleLabel={t("mysekai.loadMore")}
      errorLabel={t("mysekai.loadMoreError")}
      retryLabel={t("shared.action.tryAgain")}
      onLoadMore={loadMore}
    />
  {/if}
</CatalogueFrame>
