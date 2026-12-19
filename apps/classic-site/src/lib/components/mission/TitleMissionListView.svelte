<!-- Mission > Title. The server pages the list. -->
<script lang="ts">
  import { QueryDraft } from "#classic/query-draft.svelte.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import CardPlaceholder from "#classic/components/classic/CardPlaceholder.svelte";
  import ChipFilterRow from "#classic/components/classic/ChipFilterRow.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import SortSelectRow from "#classic/components/classic/SortSelectRow.svelte";
  import type { ClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicRemoteList } from "#classic/components/classic/list-controller.svelte.js";
  import HonorDetailDialog from "#classic/components/honor/HonorDetailDialog.svelte";
  import HonorTile from "#classic/components/honor/HonorTile.svelte";
  import type { HonorGroupMetadata } from "#content/lib/domain/honor.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import {
    createHonorDegreeAssetResolver,
    toCatalogueHonorDegree
  } from "#content/lib/honor-degree.js";
  import type { I18nTranslator as ContentSiteTranslator } from "@platform/i18n-runtime";
  import { fetchPagedResult, type PagedResult } from "#content/lib/paged-list.svelte.js";
  import type { HonorMissionItem } from "#classic/server/mission-raw.js";
  import {
    missionTypeTags,
    toMissionListSearchParams,
    type MissionListQuery,
    type MissionSortBy
  } from "#classic/mission-query.js";

  type Props = {
    region: SupportedRegion;
    query: MissionListQuery;
    catalogue: Promise<PagedResult<HonorMissionItem> | null> | PagedResult<HonorMissionItem> | null;
    t: ContentSiteTranslator;
    labels: ClassicLabels;
  };

  let { region, query, catalogue, t, labels }: Props = $props();

  const list = new ClassicRemoteList<HonorMissionItem>({
    keyOf: (mission) => mission.id,
    firstPage: () => catalogue,
    fetchPage: (page) =>
      fetchPagedResult<HonorMissionItem>(
        `${resolve("/(classic)/missions/[region]/data", { region })}?${toMissionListSearchParams("honorMissions", query, page)}`
      )
  });

  const resolveAsset = $derived(createHonorDegreeAssetResolver(region));
  const emptyGroup: HonorGroupMetadata = {
    id: null,
    name: null,
    honorType: null,
    backgroundAssetBundleName: null,
    frameName: null
  };

  // Each change starts from the last one sent, not from the URL, so quick clicks made while a
  // navigation is on its way are kept (see query-draft.svelte.ts).
  const draft = new QueryDraft<MissionListQuery>(
    () => query,
    (next) =>
      goto(
        `${resolve("/(classic)/missions/[region]", { region })}?${toMissionListSearchParams("honorMissions", next)}`,
        { reset: false }
      )
  );
  const navigateQuery = draft.commit;
  const current = $derived(draft.committed);
  // The badge marks a mission type filter only.
  const activeCount = $derived(current.types.length > 0 ? 1 : 0);

  const typeLabel = (type: string): string => {
    const key = `mission.type.${type}`;
    const label = t(key);
    return label === key ? type : label;
  };
  const typeOptions = $derived(
    missionTypeTags.honorMissions.map((tag) => ({ value: tag as string, label: typeLabel(tag) }))
  );

  const rarityOf = (rarity: string): string => {
    const key = `mission.rarity.${rarity}`;
    const label = t(key);
    return label === key ? rarity : label;
  };
  const dialogLabels = $derived({
    id: t("mission.field.id"),
    title: t("mission.field.title"),
    group: t("mission.field.group"),
    rarity: t("mission.field.rarity"),
    level: t("mission.field.level"),
    description: t("mission.field.description"),
    rewards: t("mission.rewards"),
    imageUnavailable: t("mission.imageUnavailable"),
    rarityOf
  });

  let filterOpen = $state(false);
  const filterId = "title-mission-filter";
  let dialogOpen = $state(false);
  let selected = $state.raw<HonorMissionItem | null>(null);
</script>

<ClassicPage
  title={t("mission.pageTitle.honorMissions")}
  documentTitle={t("mission.pageTitle.honorMissions")}
>
  <ListToolbar>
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
      label={t("mission.filter.missionType")}
      options={typeOptions}
      selected={current.types}
      ontoggle={(tag) =>
        navigateQuery({
          types: current.types.includes(tag)
            ? current.types.filter((value) => value !== tag)
            : [...current.types, tag]
        })}
    />
    <SortSelectRow
      order={current.sortOrder}
      onorderchange={(sortOrder) => navigateQuery({ sortOrder })}
      sortBy={current.sortBy}
      sortByOptions={[
        { value: "id", label: t("mission.field.id") },
        { value: "seq", label: t("mission.field.sequence") }
      ]}
      onsortbychange={(sortBy: MissionSortBy) => navigateQuery({ sortBy })}
      {labels}
    />
    <!-- A single Reset clears the mission types; the sort stays. -->
    <FilterActions
      active={activeCount > 0}
      {labels}
      resetColor="primary"
      onreset={() => navigateQuery({ types: [] })}
    />
  </FilterPanel>
  <ClassicListGrid
    {...list.gridProps}
    bind:root={list.root}
    key={(mission) => mission.id}
    columns={{ xs: 12, sm: 6, md: 4, lg: 3, xl: 2 }}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("mission.empty")}
    ariaLabel={t("mission.results")}
  >
    {#snippet item(mission)}
      <HonorTile
        {region}
        degree={mission.honor
          ? toCatalogueHonorDegree(mission.honor, mission.honor.group ?? emptyGroup)
          : null}
        label={mission.honor?.name ?? ""}
        {resolveAsset}
        imageUnavailableLabel={t("mission.imageUnavailable")}
        anchorKey={String(mission.id)}
        onclick={() => {
          selected = mission;
          dialogOpen = true;
        }}
      >
        <ContentTrans
          original={mission.sentence}
          contentKey={`honor_mission:${mission.id}`}
          variant="subtitle1"
          reserveSecondLine
        />
      </HonorTile>
    {/snippet}
    {#snippet placeholder()}
      <CardPlaceholder padded ratio="21.05%" lines={["90%", "40%"]} />
    {/snippet}
  </ClassicListGrid>
  <HonorDetailDialog
    {region}
    bind:open={dialogOpen}
    honor={selected?.honor ?? null}
    {resolveAsset}
    labels={dialogLabels}
  >
    {#snippet extraRows()}
      {#if selected}
        <DetailRow label={t("mission.field.description")}>
          <ContentTrans
            original={selected.sentence}
            contentKey={`honor_mission:${selected.id}`}
            align="right"
          />
        </DetailRow>
        <DetailRow
          label={t("mission.field.missionType")}
          value={typeLabel(selected.honorMissionType)}
        />
        <DetailRow label={t("mission.field.requirement")} value={selected.requirement} />
      {/if}
    {/snippet}
  </HonorDetailDialog>
</ClassicPage>
