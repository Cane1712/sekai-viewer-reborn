<script lang="ts">
  import "#classic/icons/routes/virtual-lives.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { onMount, untrack } from "svelte";
  import { getVirtualLiveBannerAssetURL } from "#content/lib/assets/index.js";
  import {
    getVirtualLiveBannerBundle,
    virtualLiveTypeLabelKey,
    type VirtualLiveListItem
  } from "#content/lib/domain/virtual-live.js";
  import { fetchPagedResult } from "#content/lib/paged-list.svelte.js";
  import ActiveFilterBar, {
    type ActiveFilterChip
  } from "#classic/components/classic/ActiveFilterBar.svelte";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ChipFilterRow from "#classic/components/classic/ChipFilterRow.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterRow from "#classic/components/classic/FilterRow.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import SearchField from "#classic/components/classic/SearchField.svelte";
  import SortToggle from "#classic/components/classic/SortToggle.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import { ListSearch } from "#classic/components/classic/list-search.svelte.js";
  import VirtualLiveAgendaRow from "#classic/components/virtual-live/VirtualLiveAgendaRow.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import {
    createDisplayFlagSync,
    keepExplicitOngoingFirst,
    ONGOING_FIRST_PARAM
  } from "#classic/list-display-flags.js";
  import { rememberListQuery } from "#classic/list-query-memory.svelte.js";
  import { getClassicSettings } from "#classic/settings/classic-settings.svelte.js";
  import {
    countVirtualLiveFilters,
    toVirtualLiveSearchParams,
    VIRTUAL_LIVE_FILTER_TYPES,
    VIRTUAL_LIVE_STATE_PARAMS,
    type VirtualLiveListQuery,
    type VirtualLiveSortBy
  } from "#classic/virtual-live-query.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));
  const statusLabels = $derived({
    upcoming: t("virtualLiveStatus.upcoming"),
    ongoing: t("virtualLiveStatus.ongoing"),
    ended: t("virtualLiveStatus.ended")
  });

  const listHref = $derived(resolve("/(classic)/virtual-lives/[region]", { region: data.region }));
  const dataHref = $derived(
    resolve("/(classic)/virtual-lives/[region]/data", { region: data.region })
  );

  const list = new ClassicRemoteList<VirtualLiveListItem>({
    keyOf: (live) => live.id,
    firstPage: () => data.catalogue,
    fetchPage: (target) =>
      fetchPagedResult<VirtualLiveListItem>(
        `${dataHref}?${toVirtualLiveSearchParams(data.query, target)}`
      ),
    spoiler: () => data.query.spoiler
  });

  rememberListQuery({
    key: () => "content_site_virtual_live_list_query",
    params: VIRTUAL_LIVE_STATE_PARAMS
  });

  const listPath = (query: VirtualLiveListQuery): string => {
    const search = keepExplicitOngoingFirst(
      toVirtualLiveSearchParams(query),
      page.url.searchParams,
      query.ongoingFirst
    ).toString();
    return `${listHref}${search ? `?${search}` : ""}`;
  };
  // A filter or sort change starts the list again from its first page.
  const navigateQuery = (overrides: Partial<VirtualLiveListQuery>): void => {
    void goto(listPath({ ...data.query, ...overrides }), { reset: false });
  };

  // The display settings live in the browser; the server orders and filters by the URL, so the
  // URL follows them. An `ongoing_first` written in the address wins for the visit and stays
  // (`list-display-flags.ts`). The URL is tracked too, so a query restored from memory, which
  // replaces the URL, gets the flags again.
  const settings = getClassicSettings();
  const syncDisplayFlags = createDisplayFlagSync();
  let mounted = $state(false);
  onMount(() => {
    mounted = true;
  });
  $effect(() => {
    if (!mounted) return;
    const setting = {
      spoiler: settings.contentDisplay.showSpoilerContent,
      ongoingFirst: settings.contentDisplay.ongoingFirst
    };
    const url = page.url;
    untrack(() => {
      const target = syncDisplayFlags({
        explicitOngoingFirst: url.searchParams.has(ONGOING_FIRST_PARAM),
        query: data.query,
        setting
      });
      if (!target) return;
      void goto(listPath({ ...data.query, ...target }), { replace: true, reset: false });
    });
  });

  const typeLabel = (type: string | null): string => (type ? t(virtualLiveTypeLabelKey(type)) : "");
  const bannerSrc = (live: VirtualLiveListItem): string | null => {
    const bundle = getVirtualLiveBannerBundle(live);
    return bundle ? getVirtualLiveBannerAssetURL(bundle, data.region) : null;
  };

  const activeCount = $derived(countVirtualLiveFilters(data.query));
  // The server filters the list by ID and live type.
  const typeOptions = $derived(
    VIRTUAL_LIVE_FILTER_TYPES.map((value) => ({ value: value as string, label: typeLabel(value) }))
  );
  const toggleType = (type: string): void =>
    navigateQuery({
      types: data.query.types.includes(type)
        ? data.query.types.filter((value) => value !== type)
        : [...data.query.types, type]
    });
  const activeChips = $derived.by((): ActiveFilterChip[] => {
    const query = data.query;
    return [
      ...(query.name
        ? [{ key: "name", label: query.name, onremove: () => navigateQuery({ name: "" }) }]
        : []),
      ...(query.id
        ? [
            {
              key: "id",
              label: `${t("virtualLiveListFilterIdLabel")}: ${query.id}`,
              onremove: () => navigateQuery({ id: "" })
            }
          ]
        : []),
      ...query.types.map((type) => ({
        key: `type:${type}`,
        label: typeLabel(type),
        onremove: () => toggleType(type)
      }))
    ];
  });

  let filterOpen = $state(false);
  // The filter guide is loaded on first use.
  let filterGuideRequested = $state(false);
  let filterGuideOpen = $state(false);
  const filterGuide = $derived({
    label: t("filterGuide.openLabel"),
    onclick: () => {
      filterGuideRequested = true;
      filterGuideOpen = true;
    }
  });
  const filterId = "virtual-live-list-filter";

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => data.query.name,
    (name) => navigateQuery({ name })
  );
  const idSearch = new ListSearch(
    () => data.query.id,
    (id) => navigateQuery({ id: /^[0-9]+$/.test(id.trim()) ? id.trim() : "" })
  );
</script>

<ClassicPage title={t("shared.nav.virtualLive")} documentTitle={t("shared.nav.virtualLive")}>
  <ListToolbar search={nameSearch} searchLabel={labels.field.title} clearLabel={labels.clearSearch}>
    {#snippet start()}
      <SortToggle
        order={data.query.sortOrder}
        onorderchange={(sortOrder) => navigateQuery({ sortOrder })}
        sortBy={data.query.sortBy}
        sortByOptions={[
          { value: "id", icon: "mdi:pound", label: labels.field.id },
          { value: "startAt", icon: "mdi:update", label: labels.field.startAt }
        ]}
        onsortbychange={(sortBy: VirtualLiveSortBy) => navigateQuery({ sortBy })}
        {labels}
      />
      {#if list.total !== null}
        <span class="cv-body2 cv-text-secondary tabular-nums"
          >{tf("virtualLive.count", { count: list.total })}</span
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
  <ActiveFilterBar
    chips={activeChips}
    listLabel={t("listActiveFilters")}
    removeLabel={(label) => tf("listFilterRemove", { label })}
    clearAllLabel={t("listFilterClearAll")}
    onclearall={() => navigateQuery({ name: "", id: "", types: [] })}
  />
  <FilterPanel
    open={filterOpen}
    id={filterId}
    guide={filterGuide}
    spacing={1}
    ariaLabel={labels.filter}
  >
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={labels.field.title}>
        <div class="max-w-full sm:w-fit">
          <SearchField
            search={nameSearch}
            label={labels.field.title}
            minWidth="200px"
            clearLabel={labels.clearSearch}
          />
        </div>
      </FilterRow>
    </div>
    <FilterRow label={t("virtualLiveListFilterIdLabel")}>
      <div class="max-w-full sm:w-fit">
        <SearchField
          search={idSearch}
          label={t("virtualLiveListFilterIdLabel")}
          clearLabel={labels.clearSearch}
        />
      </div>
    </FilterRow>
    <ChipFilterRow
      label={t("virtualLiveListFilterTypeLabel")}
      options={typeOptions}
      selected={data.query.types}
      ontoggle={toggleType}
    />
    <FilterActions
      active={activeCount > 0}
      onreset={() => navigateQuery({ name: "", id: "", types: [] })}
      {labels}
    />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(live) => live.id}
    columns={{ xs: 12 }}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("virtualLiveListEmpty")}
    ariaLabel={t("shared.nav.virtualLive")}
  >
    {#snippet item(live)}
      <VirtualLiveAgendaRow
        name={live.name ?? ""}
        contentKey={`virtualLive_name:${live.id}`}
        href={resolve("/(classic)/virtual-live/[region]/[id]", {
          region: data.region,
          id: live.id
        })}
        bannerSrc={bannerSrc(live)}
        typeLabel={typeLabel(live.virtualLiveType)}
        startAt={live.startAt}
        endAt={live.endAt}
        spoilerLabel={labels.spoiler}
        locale={text.locale}
        {statusLabels}
      />
    {/snippet}
    {#snippet placeholder()}
      <CardPlaceholder ratio="10%" lines={["70%", "40%"]} />
    {/snippet}
  </ClassicListGrid>
</ClassicPage>

{#if filterGuideRequested}
  {#await import("#classic/components/classic/FilterGuideDialog.svelte") then { default: FilterGuideDialog }}
    <FilterGuideDialog bind:open={filterGuideOpen} list="virtualLives" {t} />
  {/await}
{/if}
