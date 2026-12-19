<!-- Titles > Kizuna. The filters live in the URL and the server pages the list. -->
<script lang="ts">
  import { goto, refreshAll } from "$app/navigation";
  import { QueryDraft } from "#classic/query-draft.svelte.js";
  import { resolve } from "$app/paths";
  import { Switch } from "@platform/ui-classic";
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
  import { characterFilterOptions } from "#classic/components/classic/filter-icons.js";
  import type { ClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import { createRewardLabel } from "#classic/components/mission/reward-label.js";
  import type { BondsHonor, BondsHonorViewData } from "#content/lib/domain/honor.js";
  import type { MissionCharacterOption } from "#content/lib/domain/mission.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import {
    createHonorDegreeAssetResolver,
    toCatalogueBondsHonorDegree
  } from "#content/lib/honor-degree.js";
  import type { I18nTranslator as ContentSiteTranslator } from "@platform/i18n-runtime";
  import { fetchPagedResult, type PagedResult } from "#content/lib/paged-list.svelte.js";
  import BondsHonorDetailDialog from "./BondsHonorDetailDialog.svelte";
  import HonorTile from "./HonorTile.svelte";
  import {
    countBondsHonorFilters,
    toBondsHonorSearchParams,
    type BondsHonorListQuery,
    type HonorSortBy
  } from "#classic/honor-query.js";

  type Props = {
    region: SupportedRegion;
    query: BondsHonorListQuery;
    catalogue: Promise<PagedResult<BondsHonor> | null> | PagedResult<BondsHonor> | null;
    characters: Promise<MissionCharacterOption[] | null> | MissionCharacterOption[] | null;
    /** Unit data for the dialog's Virtual Singer outfit option (streamed; null leaves it out). */
    viewData?: Promise<BondsHonorViewData | null> | BondsHonorViewData | null;
    t: ContentSiteTranslator;
    labels: ClassicLabels;
    /** The result count line beside the filter button ("N titles"); left out when unset. */
    countLabel?: (count: number) => string;
  };

  let {
    region,
    query,
    catalogue,
    characters,
    viewData = null,
    t,
    labels,
    countLabel
  }: Props = $props();

  let bondsViewData = $state<BondsHonorViewData | null>(null);
  $effect(() => {
    let active = true;
    void Promise.resolve(viewData).then(
      (value) => {
        if (active) bondsViewData = value ?? null;
      },
      () => {}
    );
    return () => {
      active = false;
    };
  });

  const list = new ClassicRemoteList<BondsHonor>({
    keyOf: (honor) => honor.id,
    firstPage: () => catalogue,
    fetchPage: (page) =>
      fetchPagedResult<BondsHonor>(
        `${resolve("/(classic)/honors/[region]/data", { region })}?${toBondsHonorSearchParams(query, page)}`
      )
  });

  let characterList = $state<MissionCharacterOption[]>([]);
  $effect(() => {
    let active = true;
    void Promise.resolve(characters).then((items) => {
      if (active) characterList = items ?? [];
    });
    return () => {
      active = false;
    };
  });
  const characterOptions = $derived(characterFilterOptions(characterList));

  const resolveAsset = $derived(createHonorDegreeAssetResolver(region));

  const listPath = (next: BondsHonorListQuery): string =>
    `${resolve("/(classic)/honors/[region]", { region })}?${toBondsHonorSearchParams(next)}`;
  // Each change starts from the last one sent, not from the URL, so quick clicks made while a
  // navigation is on its way are kept (see query-draft.svelte.ts).
  const draft = new QueryDraft<BondsHonorListQuery>(
    () => query,
    (next) => goto(listPath(next), { reset: false })
  );
  const navigateQuery = draft.commit;
  const current = $derived(draft.committed);
  const toggle = (values: readonly number[], id: number): number[] =>
    values.includes(id) ? values.filter((value) => value !== id) : [...values, id];

  const activeCount = $derived(countBondsHonorFilters(query));
  const resetFilters = (): void =>
    navigateQuery({
      character1: [],
      character2: [],
      name: "",
      sortBy: "id",
      sortOrder: "asc",
      groupOnce: false
    });

  const rarityOf = (rarity: string): string => {
    const key = `honor.rarity.${rarity}`;
    const label = t(key);
    return label === key ? rarity : label;
  };
  const dialogLabels = $derived({
    id: t("honor.field.id"),
    title: t("honor.field.title"),
    rarity: t("honor.field.rarity"),
    availableWords: t("honor.field.availableWords"),
    level: t("honor.field.level"),
    description: t("honor.field.description"),
    bondsRank: t("honor.field.bondsRank"),
    rewards: t("honor.field.rewards"),
    cutInVoice: t("honor.bonds.cutInVoice"),
    loading: t("honor.bonds.rankLoading"),
    error: t("honor.bonds.rankError"),
    decrease: t("honor.decrease"),
    increase: t("honor.increase"),
    imageUnavailable: t("honor.imageUnavailable"),
    word: t("honor.bonds.word"),
    outfit: t("honor.bonds.outfit"),
    swapSides: t("honor.bonds.swapSides"),
    audio: labels.audio,
    rarityOf,
    resourceOf: createRewardLabel(t, "honor")
  });

  let filterOpen = $state(false);
  const filterId = "bonds-honor-list-filter";
  let dialogOpen = $state(false);
  let selected = $state.raw<BondsHonor | null>(null);

  // The search text, shared by the toolbar field (lg and up) and the filter panel's.
  const nameSearch = new ListSearch(
    () => query.name,
    (name) => navigateQuery({ name })
  );
</script>

<ClassicPage title={t("honor.pageTitle")} documentTitle={t("honor.bondsDocumentTitle")}>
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
    <IconFilterRow
      label={t("honor.filter.character1")}
      labelSpan={2}
      align="start"
      options={characterOptions}
      selected={current.character1}
      ontoggle={(id) => navigateQuery({ character1: toggle(current.character1, id) })}
    />
    <IconFilterRow
      label={t("honor.filter.character2")}
      labelSpan={2}
      align="start"
      options={characterOptions}
      selected={current.character2}
      ontoggle={(id) => navigateQuery({ character2: toggle(current.character2, id) })}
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
        degree={toCatalogueBondsHonorDegree(honor)}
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
  <BondsHonorDetailDialog
    bind:open={dialogOpen}
    honor={selected}
    {region}
    {resolveAsset}
    labels={dialogLabels}
    viewData={bondsViewData}
  />
</ClassicPage>
