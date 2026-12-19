<!-- Titles > Others. The filters live in the URL and the server pages the list. -->
<script lang="ts">
  import { goto, refreshAll } from "$app/navigation";
  import { QueryDraft } from "#classic/query-draft.svelte.js";
  import { resolve } from "$app/paths";
  import { Switch } from "@platform/ui-classic";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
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
  import SortSelectRow from "#classic/components/classic/SortSelectRow.svelte";
  import type { ClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import type { Honor, HonorGroupMetadata } from "#content/lib/domain/honor.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import {
    createHonorDegreeAssetResolver,
    toCatalogueHonorDegree
  } from "#content/lib/honor-degree.js";
  import type { I18nTranslator as ContentSiteTranslator } from "@platform/i18n-runtime";
  import { fetchPagedResult, type PagedResult } from "#content/lib/paged-list.svelte.js";
  import HonorDetailDialog from "./HonorDetailDialog.svelte";
  import HonorTile from "./HonorTile.svelte";
  import {
    countHonorFilters,
    toHonorSearchParams,
    type HonorListQuery,
    type HonorSortBy
  } from "#classic/honor-query.js";

  type Props = {
    region: SupportedRegion;
    query: HonorListQuery;
    catalogue: Promise<PagedResult<Honor> | null> | PagedResult<Honor> | null;
    honorTypes: Promise<string[]> | string[];
    t: ContentSiteTranslator;
    labels: ClassicLabels;
    /** The result count line beside the filter button ("N titles"); left out when unset. */
    countLabel?: (count: number) => string;
  };

  let { region, query, catalogue, honorTypes, t, labels, countLabel }: Props = $props();

  const list = new ClassicRemoteList<Honor>({
    keyOf: (honor) => honor.id,
    firstPage: () => catalogue,
    fetchPage: (page) =>
      fetchPagedResult<Honor>(
        `${resolve("/(classic)/honors/[region]/data", { region })}?${toHonorSearchParams(query, page)}`
      )
  });

  let types = $state<string[]>([]);
  $effect(() => {
    let active = true;
    void Promise.resolve(honorTypes).then((value) => {
      if (active) types = value;
    });
    return () => {
      active = false;
    };
  });

  const resolveAsset = $derived(createHonorDegreeAssetResolver(region));
  const emptyGroup: HonorGroupMetadata = {
    id: null,
    name: null,
    honorType: null,
    backgroundAssetBundleName: null,
    frameName: null
  };

  const listPath = (next: HonorListQuery): string => {
    const search = toHonorSearchParams(next).toString();
    return `${resolve("/(classic)/honors/[region]", { region })}${search ? `?${search}` : ""}`;
  };
  // Each change starts from the last one sent, not from the URL, so quick clicks made while a
  // navigation is on its way are kept (see query-draft.svelte.ts).
  const draft = new QueryDraft<HonorListQuery>(
    () => query,
    (next) => goto(listPath(next), { reset: false })
  );
  const navigateQuery = draft.commit;
  const current = $derived(draft.committed);

  const activeCount = $derived(countHonorFilters(query));
  const resetFilters = (): void =>
    navigateQuery({ honorType: null, name: "", sortBy: "id", sortOrder: "asc", groupOnce: false });

  const typeLabel = (type: string): string => {
    const key = `honor.type.${type}`;
    const label = t(key);
    return label === key ? type : label;
  };
  const typeOptions = $derived([
    { value: "", label: t("honor.filter.notSet") },
    ...types.map((type) => ({ value: type, label: typeLabel(type) }))
  ]);

  const rarityOf = (rarity: string): string => {
    const key = `honor.rarity.${rarity}`;
    const label = t(key);
    return label === key ? rarity : label;
  };
  const dialogLabels = $derived({
    id: t("honor.field.id"),
    title: t("honor.field.title"),
    group: t("honor.field.group"),
    rarity: t("honor.field.rarity"),
    level: t("honor.field.level"),
    description: t("honor.field.description"),
    rewards: t("honor.field.rewards"),
    imageUnavailable: t("honor.imageUnavailable"),
    rarityOf
  });

  let filterOpen = $state(false);
  const filterId = "honor-list-filter";
  let dialogOpen = $state(false);
  let selected = $state.raw<Honor | null>(null);

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => query.name,
    (name) => navigateQuery({ name })
  );
</script>

<ClassicPage title={t("honor.pageTitle")} documentTitle={t("honor.documentTitle")}>
  <ListToolbar
    search={nameSearch}
    searchLabel={t("honor.field.title")}
    clearLabel={labels.clearSearch}
  >
    {#snippet start()}
      {#if list.total !== null && countLabel}
        <span class="cv-body2 cv-text-secondary tabular-nums">{countLabel(list.total)}</span>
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
    <ChipFilterRow
      label={t("honor.filter.type")}
      labelSpan={2}
      options={typeOptions}
      selected={[current.honorType ?? ""]}
      ontoggle={(type) =>
        navigateQuery({ honorType: type === "" || type === current.honorType ? null : type })}
    />
    <SortSelectRow
      order={current.sortOrder}
      onorderchange={(sortOrder) => navigateQuery({ sortOrder })}
      sortBy={current.sortBy}
      sortByOptions={[
        { value: "id", label: t("honor.field.id") },
        { value: "seq", label: t("honor.field.sequence") }
      ]}
      onsortbychange={(sortBy: HonorSortBy) => navigateQuery({ sortBy })}
      {labels}
    />
    <!-- From lg up the search is in the toolbar row. -->
    <div class="lg:hidden">
      <FilterRow label={t("honor.field.title")} labelSpan={2}>
        <SearchField
          search={nameSearch}
          label={t("honor.field.title")}
          clearLabel={labels.clearSearch}
        />
      </FilterRow>
    </div>
    <FilterRow label={t("honor.filter.groupOnce")} labelSpan={2}>
      <Switch
        checked={current.groupOnce}
        ariaLabel={t("honor.filter.groupOnce")}
        onchange={(groupOnce) => navigateQuery({ groupOnce })}
      />
    </FilterRow>
    <FilterActions active={activeCount > 0} onreset={resetFilters} {labels} />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(honor) => honor.id}
    columns={{ xs: 12, sm: 6, md: 4, lg: 3 }}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("honor.empty")}
    ariaLabel={t("honor.results")}
  >
    {#snippet item(honor)}
      <HonorTile
        {region}
        degree={toCatalogueHonorDegree(honor, honor.group ?? emptyGroup)}
        label={honor.name ?? ""}
        {resolveAsset}
        imageUnavailableLabel={t("honor.imageUnavailable")}
        anchorKey={String(honor.id)}
        onclick={() => {
          selected = honor;
          dialogOpen = true;
        }}
      >
        <ContentTrans
          original={honor.name ?? ""}
          contentKey={honor.name ? `honor_name:${honor.name}` : undefined}
          variant="subtitle1"
          reserveSecondLine
        />
      </HonorTile>
    {/snippet}
    {#snippet placeholder()}
      <CardPlaceholder padded ratio="21.05%" lines={["90%", "60%"]} />
    {/snippet}
  </ClassicListGrid>
  <HonorDetailDialog
    {region}
    bind:open={dialogOpen}
    honor={selected}
    {resolveAsset}
    labels={dialogLabels}
    levelDetails
  />
</ClassicPage>
