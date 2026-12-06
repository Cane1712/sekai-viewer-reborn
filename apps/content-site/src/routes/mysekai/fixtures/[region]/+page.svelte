<script lang="ts">
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import CatalogueFrame from "#lib/components/mission/CatalogueFrame.svelte";
  import CharacterChipRow from "#lib/components/shared/CharacterChipRow.svelte";
  import ListToolbarButton from "#lib/components/shared/ListToolbarButton.svelte";
  import MysekaiFixtureTile from "#lib/components/mysekai/MysekaiFixtureTile.svelte";
  import MysekaiLoadMore from "#lib/components/mysekai/MysekaiLoadMore.svelte";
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
  import { fetchPagedResult, PagedList } from "#lib/paged-list.svelte.js";
  import { createPageTitle } from "#lib/page-title.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const i18n = createStreamedTranslator(() => data, ["common", "mysekai"]);
  const t = $derived(i18n.t);

  const list = new PagedList<MysekaiFixture>((fixture) => fixture.id);
  let filters = $state<MysekaiFixtureFilters | null>(null);
  let filtersRegion: string | null = null;
  // False until the region's filters first resolve, so the character row can hold its place.
  let filtersLoaded = $state(false);

  $effect(() => {
    list.reset(Promise.resolve(data.catalogue));
  });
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
  $effect(() => {
    let active = true;
    total = null;
    void Promise.resolve(data.catalogue).then((result) => {
      if (active) total = result?.pagination.total ?? null;
    });
    return () => {
      active = false;
    };
  });

  const title = $derived(t("navigation.mysekaiFixtures"));
  const labels = $derived({
    title,
    home: t("home"),
    search: t("mysekai.fixture.search"),
    searchAction: t("mysekai.searchAction"),
    loading: t("mysekai.loading"),
    empty: t("mysekai.empty"),
    error: t("mysekai.error"),
    retry: t("mysekai.retry"),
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
    total === null
      ? null
      : t("mysekai.fixture.count", "{count} furniture items").replace(
          "{count}",
          new Intl.NumberFormat(data.uiLocale).format(total)
        )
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
      t("mysekai.unit"),
      t("mysekai.unitAll", "All units"),
      data.query.unitTagId,
      unitTags,
      (unitTagId) => navigateQuery({ unitTagId })
    )}
  </div>
  <div
    class="join shrink-0"
    role="group"
    aria-label={t("mysekai.sortOrder")}
    data-swipe-region-skip
  >
    <ListToolbarButton
      icon="mdi:numeric"
      label={t("mysekai.sortOrder")}
      ariaLabel={sortLabel}
      title={sortLabel}
      sortIndicatorIcon={data.query.sortOrder === "asc" ? "mdi:arrow-up" : "mdi:arrow-down"}
      class="join-item btn-primary size-11"
      onclick={() => navigateQuery({ sortOrder: data.query.sortOrder === "asc" ? "desc" : "asc" })}
    />
  </div>
{/snippet}

{#snippet characterFilter()}
  <CharacterChipRow
    headingId="fixture-characters"
    heading={t("mysekai.characterLabel")}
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
          <div class="aspect-square w-full rounded-lg bg-(--archive-surface-sunken)"></div>
          <div class="mt-1.5 h-3 w-3/4 rounded bg-(--archive-surface-sunken)"></div>
          <div class="mt-1 h-3 w-1/2 rounded bg-(--archive-surface-sunken)"></div>
        </div>
      {/each}
    </div>
  {/snippet}
  <ul class="grid grid-cols-3 items-stretch gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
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
  <MysekaiLoadMore
    hasNext={list.hasNext}
    isLoading={list.isLoadingMore}
    error={list.loadMoreError}
    loadingLabel={t("mysekai.loadingMore")}
    idleLabel={t("mysekai.loadMore")}
    errorLabel={t("mysekai.loadMoreError")}
    retryLabel={t("mysekai.retry")}
    onLoadMore={loadMore}
  />
</CatalogueFrame>
