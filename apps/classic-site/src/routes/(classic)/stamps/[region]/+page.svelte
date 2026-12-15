<script lang="ts">
  import "#classic/icons/routes/stamps.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { getStampImageURL } from "#content/lib/assets/index.js";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import {
    stampCategories,
    stampSources,
    type StampItem,
    type StampListQuery
  } from "#content/lib/domain/stamp.js";
  import { fetchPagedResult } from "#content/lib/paged-list.svelte.js";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ChipFilterRow from "#classic/components/classic/ChipFilterRow.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import IconFilterRow from "#classic/components/classic/IconFilterRow.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import SortToggle from "#classic/components/classic/SortToggle.svelte";
  import { characterFilterOptions } from "#classic/components/classic/filter-icons.js";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import StampPreviewDialog from "#classic/components/stamp/StampPreviewDialog.svelte";
  import StampTile from "#classic/components/stamp/StampTile.svelte";
  import { characterNameText } from "#classic/content-translation.svelte.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { rememberListQuery } from "#classic/list-query-memory.svelte.js";
  import { QueryDraft } from "#classic/query-draft.svelte.js";
  import {
    STAMP_LIST_STATE_PARAMS,
    countStampListFilters,
    toClassicStampSearchParams
  } from "#classic/stamp-classic.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));

  const listHref = $derived(resolve("/(classic)/stamps/[region]", { region: data.region }));
  const dataHref = $derived(resolve("/(classic)/stamps/[region]/data", { region: data.region }));

  const list = new ClassicRemoteList<StampItem>({
    keyOf: (stamp) => stamp.id,
    firstPage: () => data.catalogue,
    fetchPage: (target) =>
      fetchPagedResult<StampItem>(`${dataHref}?${toClassicStampSearchParams(data.query, target)}`),
    spoiler: () => data.query.spoiler
  });

  rememberListQuery({
    key: () => "content_site_stamp_list_query",
    params: STAMP_LIST_STATE_PARAMS
  });

  let characters = $state<MissionCharacterOption[]>([]);
  $effect(() => {
    let active = true;
    void Promise.resolve(data.characters).then((items) => {
      if (active) characters = items ?? [];
    });
    return () => {
      active = false;
    };
  });
  const characterOptions = $derived(characterFilterOptions(characters));

  let previewStamp = $state<StampItem | null>(null);
  let previewOpen = $state(false);
  const openPreview = (stamp: StampItem): void => {
    previewStamp = stamp;
    previewOpen = true;
  };

  const listPath = (query: StampListQuery): string => {
    const search = toClassicStampSearchParams(query).toString();
    return `${listHref}${search ? `?${search}` : ""}`;
  };
  // Each stamp filter applies at once. Each change starts from the last one sent, not
  // from the URL, so quick clicks made while a navigation is on its way are kept.
  const draft = new QueryDraft<StampListQuery>(
    () => data.query,
    (query) => goto(listPath(query), { reset: false })
  );
  const navigateQuery = draft.commit;
  const query = $derived(draft.committed);

  const activeCount = $derived(countStampListFilters(query));
  const resetFilters = (): void =>
    navigateQuery({
      characterId: null,
      secondCharacterId: null,
      category: null,
      source: null,
      name: ""
    });

  // A stamp shows the first character and, when chosen, the second. Choosing a second character
  // before a first makes it the first.
  const toggleFirst = (id: number): void => {
    if (query.characterId === id) {
      navigateQuery({ characterId: query.secondCharacterId, secondCharacterId: null });
    } else {
      navigateQuery({
        characterId: id,
        secondCharacterId: query.secondCharacterId === id ? null : query.secondCharacterId
      });
    }
  };
  const toggleSecond = (id: number): void => {
    if (query.characterId === null) navigateQuery({ characterId: id });
    else if (query.secondCharacterId === id) navigateQuery({ secondCharacterId: null });
    else if (query.characterId !== id) navigateQuery({ secondCharacterId: id });
  };

  const typeOptions = $derived(
    stampCategories.map((category) => ({ value: category, label: t(`stamp.category.${category}`) }))
  );
  const sourceOptions = $derived(
    stampSources.map((source) => ({ value: source, label: t(`stamp.source.${source}`) }))
  );

  let filterOpen = $state(false);
  const filterId = "stamp-list-filter";

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => data.query.name,
    (name) => navigateQuery({ name })
  );
</script>

<ClassicPage title={t("shared.nav.stamp")} documentTitle={t("stamp.documentTitle")}>
  <ListToolbar search={nameSearch} searchLabel={labels.search} clearLabel={labels.clearSearch}>
    {#snippet start()}
      <SortToggle
        order={query.sortOrder}
        onorderchange={(sortOrder) => navigateQuery({ sortOrder })}
        {labels}
      />
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("stamp.count", { count: list.total })}</span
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
  <FilterPanel open={filterOpen} id={filterId} spacing={1} ariaLabel={labels.filter}>
    <IconFilterRow
      label={t("stamp.filter.character1")}
      options={characterOptions}
      selected={query.characterId === null ? [] : [query.characterId]}
      ontoggle={toggleFirst}
    />
    <IconFilterRow
      label={t("stamp.filter.character2")}
      options={characterOptions}
      selected={query.secondCharacterId === null ? [] : [query.secondCharacterId]}
      ontoggle={toggleSecond}
    />
    <ChipFilterRow
      label={t("stamp.filter.type")}
      options={typeOptions}
      selected={query.category === null ? [] : [query.category]}
      ontoggle={(category) =>
        navigateQuery({ category: query.category === category ? null : category })}
    />
    <ChipFilterRow
      label={t("stamp.source")}
      options={sourceOptions}
      selected={query.source === null ? [] : [query.source]}
      ontoggle={(source) => navigateQuery({ source: query.source === source ? null : source })}
    />
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={labels.search}>
        <div class="max-w-full sm:w-fit">
          <SearchField
            search={nameSearch}
            label={labels.search}
            minWidth="200px"
            clearLabel={labels.clearSearch}
          />
        </div>
      </FilterRow>
    </div>
    <FilterActions active={activeCount > 0} onreset={resetFilters} {labels} />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(stamp) => stamp.id}
    columns={{ xs: 6, sm: 4, md: 3, lg: 2 }}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("stamp.empty")}
    ariaLabel={t("stamp.results")}
  >
    {#snippet item(stamp)}
      <StampTile
        {stamp}
        imageSrc={getStampImageURL(stamp.assetbundleName, data.region)}
        onpreview={() => openPreview(stamp)}
      />
    {/snippet}
    {#snippet placeholder()}
      <CardPlaceholder ratio="86.49%" mediaOffset />
    {/snippet}
  </ClassicListGrid>
</ClassicPage>

<StampPreviewDialog
  bind:open={previewOpen}
  stamp={previewStamp}
  region={data.region}
  {characters}
  characterName={(character) => characterNameText(character.id, character.name)}
  {t}
/>
