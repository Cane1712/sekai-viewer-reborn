<script lang="ts">
  import "#classic/icons/routes/mysekai.js";
  import { QueryDraft } from "#classic/query-draft.svelte.js";
  import { goto, refreshAll, replaceState } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { Autocomplete, Select } from "@platform/ui-classic";
  import {
    getMysekaiFixtureThumbnailURL,
    getMysekaiMaterialIconURL
  } from "#content/lib/assets/index.js";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import IconFilterRow from "#classic/components/classic/IconFilterRow.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import SortSelectRow from "#classic/components/classic/SortSelectRow.svelte";
  import ViewModeToggle from "#classic/components/classic/ViewModeToggle.svelte";
  import { characterFilterOptions, toggleValue } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import MysekaiFixtureAgendaRow from "#classic/components/mysekai/MysekaiFixtureAgendaRow.svelte";
  import MysekaiFixtureGridCard from "#classic/components/mysekai/MysekaiFixtureGridCard.svelte";
  import MysekaiTabs from "#classic/components/mysekai/MysekaiTabs.svelte";
  import type { CardListViewMode } from "#content/lib/card-list-view.js";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import {
    getMysekaiFixtureTagsOfType,
    type MysekaiFixtureFilters
  } from "#content/lib/domain/mysekai.js";
  import {
    countClassicFixtureFilters,
    DEFAULT_CLASSIC_FIXTURE_LIST_QUERY,
    getSelectedFixtureTag,
    setSelectedFixtureTag,
    toClassicFixtureSearchParams,
    type ClassicFixtureListQuery,
    type FixtureTagGroup,
    type MysekaiFixtureListEntry
  } from "#classic/mysekai-fixture-query.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { rememberListQuery } from "#classic/list-query-memory.svelte.js";
  import { getCurrentListUrl } from "#content/lib/list-return.svelte.js";
  import { fetchPagedResult } from "#content/lib/paged-list.svelte.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const list = new ClassicRemoteList<MysekaiFixtureListEntry>({
    keyOf: (fixture) => fixture.id,
    firstPage: () => data.catalogue,
    fetchPage: (target) =>
      fetchPagedResult<MysekaiFixtureListEntry>(
        `${resolve("/(classic)/mysekai/fixtures/[region]/data", { region: data.region })}?${toClassicFixtureSearchParams(data.query, target)}`
      )
  });

  rememberListQuery({
    key: () => "content_site_mysekai_fixture_list_query",
    params: [
      "view",
      "sort_by",
      "sort_order",
      "name",
      "main_genre_id",
      "sub_genre_id",
      "tag",
      "chara",
      "sketch",
      "convert",
      "assembled",
      "disassembled"
    ]
  });

  let filters = $state<MysekaiFixtureFilters | null>(null);
  let characters = $state<MissionCharacterOption[]>([]);
  $effect(() => {
    let active = true;
    void Promise.resolve(data.filters).then((value) => {
      if (active) filters = value;
    });
    void Promise.resolve(data.characters).then((value) => {
      if (active) characters = value ?? [];
    });
    return () => {
      active = false;
    };
  });

  // The view is presentation only: it lives in `?view=` and changes without reloading the list.
  type FixtureView = Extract<CardListViewMode, "grid" | "agenda">;
  const readView = (): FixtureView =>
    getCurrentListUrl().searchParams.get("view") === "agenda" ? "agenda" : "grid";
  // Follows the URL, which the list memory below may replace with the saved view.
  let view = $derived<FixtureView>(readView());
  const setView = (mode: CardListViewMode): void => {
    view = mode === "agenda" ? "agenda" : "grid";
    const url = new URL(getCurrentListUrl().href);
    if (view === "grid") url.searchParams.delete("view");
    else url.searchParams.set("view", view);
    replaceState(`${url.pathname}${url.search}${url.hash}`, page.state);
  };

  const listPath = (query: ClassicFixtureListQuery): string => {
    const params = toClassicFixtureSearchParams(query);
    if (view === "agenda") params.set("view", "agenda");
    const search = params.toString();
    return `${resolve("/(classic)/mysekai/fixtures/[region]", { region: data.region })}${search ? `?${search}` : ""}`;
  };
  // The panel's selections are pending until Apply. The search goes to the URL at once, on top
  // of the last change sent. A changed query starts the list again from its first page.
  const draft = new QueryDraft<ClassicFixtureListQuery>(
    () => data.query,
    (query) => goto(listPath(query), { reset: false })
  );
  const navigateQuery = draft.commit;
  const pending = $derived(draft.current);
  // Reset clears the pending selections; the search, which applies as you type, clears at once.
  const resetFilters = (): void => {
    const { name: _name, ...filters } = DEFAULT_CLASSIC_FIXTURE_LIST_QUERY;
    draft.stage({
      ...filters,
      sortBy: draft.current.sortBy,
      sortOrder: draft.current.sortOrder
    });
    if (draft.committed.name) navigateQuery({ name: "" });
  };

  // The genre and sub genre with ID 1 are left out of the pickers.
  const mainGenres = $derived((filters?.mainGenres ?? []).filter((genre) => genre.id !== 1));
  const subGenres = $derived.by(() => {
    // A local value built once per call, never mutated reactively.
    // eslint-disable-next-line svelte/prefer-svelte-reactivity
    const byId = new Map<number, { id: number; name: string }>();
    for (const genre of filters?.mainGenres ?? []) {
      for (const sub of genre.subGenres)
        if (sub.id !== 1 && !byId.has(sub.id)) byId.set(sub.id, sub);
    }
    return [...byId.values()].sort((a, b) => a.id - b.id);
  });
  const genreNames = $derived(
    new Map((filters?.mainGenres ?? []).map((genre) => [genre.id, genre.name]))
  );
  const subGenreNames = $derived(
    new Map(
      (filters?.mainGenres ?? []).flatMap((genre) =>
        genre.subGenres.map((sub) => [sub.id, sub.name])
      )
    )
  );
  const tagNames = $derived(new Map((filters?.tags ?? []).map((tag) => [tag.id, tag.name])));
  const tagsOf = (fixture: MysekaiFixtureListEntry): string[] =>
    fixture.tagIds.flatMap((id) => {
      const name = tagNames.get(id);
      return name ? [name] : [];
    });

  const toOption = (item: { id: number; name: string }) => ({
    value: String(item.id),
    label: item.name
  });
  const parseId = (value: string | null): number | null => (value ? Number(value) : null);
  const characterOptions = $derived(characterFilterOptions(characters));

  // Series, unit and the remaining tags are separate pickers; every chosen tag is required, so
  // they combine (`?tag=` carries them all and the server filters).
  const allTags = $derived(filters?.tags ?? []);
  const tagGroups = $derived([
    {
      key: "series",
      type: "series" as const,
      label: t("mysekai.series"),
      options: getMysekaiFixtureTagsOfType(allTags, "series").map(toOption)
    },
    {
      key: "unit",
      type: "unit" as const,
      label: labels.field.unit,
      options: getMysekaiFixtureTagsOfType(allTags, "unit").map(toOption)
    },
    {
      key: "tag",
      type: null,
      label: t("mysekai.fixture.tag"),
      options: allTags
        .filter((tag) => tag.mysekaiFixtureTagType !== "series")
        .filter((tag) => tag.mysekaiFixtureTagType !== "unit")
        .map(toOption)
    }
  ]);
  const selectedTag = (type: FixtureTagGroup): string | null => {
    const id = getSelectedFixtureTag(pending.tagIds, allTags, type);
    return id === null ? null : String(id);
  };
  const setTag = (type: FixtureTagGroup, tagId: number | null): void =>
    draft.stage({
      tagIds: setSelectedFixtureTag(draft.current.tagIds, allTags, type, tagId)
    });

  const flagOptions = $derived([
    { value: "", label: t("mysekai.all") },
    { value: "true", label: t("mysekai.yes") },
    { value: "false", label: t("mysekai.no") }
  ]);
  const flagValue = (flag: boolean | null): string => (flag === null ? "" : String(flag));
  const parseFlag = (value: string): boolean | null =>
    value === "true" ? true : value === "false" ? false : null;
  type FlagKey = "sketch" | "convert" | "assembled" | "disassembled";
  const flagPatch = (key: FlagKey, value: boolean | null): Partial<ClassicFixtureListQuery> => {
    const patch: Partial<ClassicFixtureListQuery> = {};
    patch[key] = value;
    return patch;
  };
  const statusFilters = $derived([
    { key: "sketch", label: t("mysekai.fixture.sketch") },
    { key: "convert", label: t("mysekai.fixture.convert") },
    { key: "assembled", label: t("mysekai.fixture.assembled") },
    { key: "disassembled", label: t("mysekai.fixture.disassembled") }
  ] as const);

  const activeCount = $derived(countClassicFixtureFilters(data.query));
  let filterOpen = $state(false);
  const filterId = "mysekai-fixture-filter";

  const detailHref = (fixture: MysekaiFixtureListEntry): string =>
    resolve("/(classic)/mysekai/fixture/[region]/[id]", {
      region: data.region,
      id: String(fixture.id)
    });
  const columns = $derived(
    view === "grid" ? ({ xs: 6, sm: 4, md: 3, xl: 2 } as const) : ({ xs: 12 } as const)
  );

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => data.query.name,
    (name) => navigateQuery({ name })
  );
</script>

<ClassicPage title={t("mysekai.title")} documentTitle={t("mysekai.fixture.documentTitle")}>
  <MysekaiTabs current="fixtures" region={data.region} />
  <ListToolbar search={nameSearch} searchLabel={labels.field.title} clearLabel={labels.clearSearch}>
    {#snippet start()}
      <ViewModeToggle value={view} modes={["grid", "agenda"]} onchange={setView} {labels} />
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("mysekai.fixture.count", { count: list.total })}</span
        >
      {/if}
    {/snippet}
    {#snippet end()}
      <FilterToggleButton
        open={filterOpen}
        onclick={() => (filterOpen = !filterOpen)}
        {activeCount}
        sortIcon
        controls={filterId}
        label={labels.filter}
      />
    {/snippet}
  </ListToolbar>
  <FilterPanel open={filterOpen} id={filterId} ariaLabel={labels.filter}>
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={labels.field.title}>
        <SearchField
          search={nameSearch}
          label={labels.field.title}
          minWidth="200px"
          clearLabel={labels.clearSearch}
        />
      </FilterRow>
    </div>
    <SortSelectRow
      order={pending.sortOrder}
      onorderchange={(sortOrder) => draft.stage({ sortOrder })}
      sortBy={pending.sortBy}
      sortByOptions={[
        { value: "id", label: labels.field.id },
        { value: "name", label: labels.field.title }
      ]}
      onsortbychange={(sortBy) => draft.stage({ sortBy })}
      {labels}
    />
    <FilterRow label={t("mysekai.genre")}>
      <div class="grid grid-cols-1 gap-2 md:grid-cols-2">
        <Autocomplete
          label={t("mysekai.genre")}
          hideLabel
          placeholder={t("mysekai.genre")}
          size="small"
          fullWidth
          options={mainGenres.map(toOption)}
          value={pending.mainGenreId === null ? null : String(pending.mainGenreId)}
          onchange={(value) => draft.stage({ mainGenreId: parseId(value) })}
        />
        <Autocomplete
          label={t("mysekai.fixture.subgenre")}
          hideLabel
          placeholder={t("mysekai.fixture.subgenre")}
          size="small"
          fullWidth
          options={subGenres.map(toOption)}
          value={pending.subGenreId === null ? null : String(pending.subGenreId)}
          onchange={(value) => draft.stage({ subGenreId: parseId(value) })}
        />
      </div>
    </FilterRow>
    <FilterRow label={t("mysekai.fixture.tag")}>
      <div class="grid grid-cols-1 gap-2 md:grid-cols-3">
        {#each tagGroups as group (group.key)}
          <Autocomplete
            label={group.label}
            hideLabel
            placeholder={group.label}
            size="small"
            fullWidth
            options={group.options}
            value={selectedTag(group.type)}
            onchange={(value) => setTag(group.type, parseId(value))}
          />
        {/each}
      </div>
    </FilterRow>
    <IconFilterRow
      label={t("mysekai.fixture.characterTalk")}
      options={characterOptions}
      selected={pending.characterIds}
      ontoggle={(id) => draft.stage({ characterIds: toggleValue(draft.current.characterIds, id) })}
    />
    <FilterRow label={t("mysekai.fixture.status")}>
      <div class="grid grid-cols-1 gap-2 md:grid-cols-4">
        {#each statusFilters as filter (filter.key)}
          <Select
            label={filter.label}
            size="small"
            fullWidth
            options={flagOptions}
            value={flagValue(pending[filter.key])}
            onchange={(value) => draft.stage(flagPatch(filter.key, parseFlag(value)))}
          />
        {/each}
      </div>
    </FilterRow>
    <FilterActions
      active={countClassicFixtureFilters(pending) > 0}
      onapply={() => {
        draft.apply();
        filterOpen = false;
      }}
      onreset={resetFilters}
      {labels}
    />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(fixture) => fixture.id}
    {columns}
    onretry={() => void refreshAll()}
    {labels}
    ariaLabel={t("mysekai.results")}
  >
    {#snippet item(fixture)}
      {#if view === "agenda"}
        <MysekaiFixtureAgendaRow
          href={detailHref(fixture)}
          name={fixture.name}
          imageSrc={getMysekaiFixtureThumbnailURL(fixture)}
          genre={genreNames.get(fixture.mysekaiFixtureMainGenreId ?? 0) ?? null}
          subGenre={subGenreNames.get(fixture.mysekaiFixtureSubGenreId ?? 0) ?? null}
          tags={tagsOf(fixture)}
          materials={fixture.materialCosts.map((cost, index) => ({
            key: `${cost.materialId}-${index}`,
            src: getMysekaiMaterialIconURL(cost.iconAssetbundleName),
            name: cost.name ?? "",
            quantity: cost.quantity
          }))}
        />
      {:else}
        <MysekaiFixtureGridCard
          href={detailHref(fixture)}
          name={fixture.name}
          imageSrc={getMysekaiFixtureThumbnailURL(fixture)}
          genre={genreNames.get(fixture.mysekaiFixtureMainGenreId ?? 0) ?? null}
          tags={tagsOf(fixture)}
        />
      {/if}
    {/snippet}
    {#snippet placeholder()}
      {#if view === "agenda"}
        <div class="cv-paper cv-elevation-1 mx-auto p-[4%] md:max-w-[80%] md:p-[2%]">
          <div class="grid grid-cols-12 items-center gap-2">
            <div class="col-span-3 sm:col-span-2 md:col-span-1">
              <span class="cv-skeleton cv-skeleton--rectangular block aspect-square w-full"></span>
            </div>
            <div class="col-span-9 sm:col-span-3 md:col-span-4">
              <span class="cv-skeleton cv-skeleton--text block w-4/5"></span>
              <span class="cv-skeleton cv-skeleton--text block w-3/5"></span>
            </div>
            <div class="col-span-12 sm:col-span-7">
              <span class="cv-skeleton cv-skeleton--text block w-[90%]"></span>
              <span class="cv-skeleton cv-skeleton--text block w-[90%]"></span>
            </div>
          </div>
        </div>
      {:else}
        <CardPlaceholder ratio="100%" lines={["90%", "60%", "40%"]} />
      {/if}
    {/snippet}
  </ClassicListGrid>
</ClassicPage>
