<!-- Mission > Normal and Mission > Beginner. The loader returns the whole list; filters and sort
     apply here and live in the URL. -->
<script lang="ts">
  import { QueryDraft } from "#classic/query-draft.svelte.js";
  import { goto, refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import ChipFilterRow from "#classic/components/classic/ChipFilterRow.svelte";
  import ClassicListGrid from "#classic/components/classic/ClassicListGrid.svelte";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import FilterActions from "#classic/components/classic/FilterActions.svelte";
  import FilterPanel from "#classic/components/classic/FilterPanel.svelte";
  import FilterToggleButton from "#classic/components/classic/FilterToggleButton.svelte";
  import ListToolbar from "#classic/components/classic/ListToolbar.svelte";
  import SortSelectRow from "#classic/components/classic/SortSelectRow.svelte";
  import type { ClassicLabels } from "#classic/components/classic/labels.js";
  import { ClassicLocalList } from "#classic/components/classic/list-controller.svelte.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import type { I18nTranslator as ContentSiteTranslator } from "@platform/i18n-runtime";
  import MissionRewardTile from "./MissionRewardTile.svelte";
  import {
    formatMissionSentence,
    matchesMissionTypes,
    missionTypeTags,
    sortMissions,
    toMissionListSearchParams,
    type MissionListQuery,
    type MissionSortBy,
    type RewardMissionItem
  } from "#classic/mission-query.js";
  import { createRewardLabel } from "./reward-label.js";

  type Props = {
    region: SupportedRegion;
    family: "normalMissions" | "beginnerMissions";
    query: MissionListQuery;
    missions: Promise<RewardMissionItem[] | null> | RewardMissionItem[] | null;
    t: ContentSiteTranslator;
    labels: ClassicLabels;
  };

  let { region, family, query, missions, t, labels }: Props = $props();

  const list = new ClassicLocalList<RewardMissionItem>({
    source: () => missions,
    view: (all) =>
      sortMissions(
        all.filter((mission) => matchesMissionTypes(mission.missionType, query.types)),
        query
      ),
    resetKey: () => toMissionListSearchParams(family, query).toString()
  });

  // Each change starts from the last one sent, not from the URL, so quick clicks made while a
  // navigation is on its way are kept (see query-draft.svelte.ts).
  const draft = new QueryDraft<MissionListQuery>(
    () => query,
    (next) =>
      goto(
        `${resolve("/(classic)/missions/[region]", { region })}?${toMissionListSearchParams(family, next)}`,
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
    missionTypeTags[family].map((tag) => ({ value: tag as string, label: typeLabel(tag) }))
  );
  const rewardLabel = $derived(createRewardLabel(t));
  const formatNumber = (value: number): string => value.toLocaleString();

  let filterOpen = $state(false);
  const filterId = $derived(`${family}-filter`);
</script>

<ClassicPage
  title={t(`mission.pageTitle.${family}`)}
  documentTitle={t(`mission.pageTitle.${family}`)}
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
    columns={{ xs: 12, md: 6 }}
    onretry={() => void refreshAll()}
    {labels}
    emptyText={t("mission.empty")}
    ariaLabel={t("mission.results")}
  >
    {#snippet item(mission)}
      <MissionRewardTile
        sentence={formatMissionSentence(mission.sentence, mission.requirement, formatNumber)}
        contentKey={`${family === "normalMissions" ? "normal_mission" : "beginner_mission"}:${mission.id}`}
        rewards={mission.rewards}
        {region}
        {rewardLabel}
        anchorKey={String(mission.id)}
      />
    {/snippet}
    {#snippet placeholder()}
      <div class="cv-card grid grid-cols-12 items-center">
        <div class="cv-card-content col-span-8">
          <span class="cv-skeleton cv-skeleton--text cv-subtitle1 block w-[90%]"></span>
        </div>
        <div class="col-span-4 flex justify-center">
          <span class="cv-skeleton cv-skeleton--rectangular block size-12"></span>
        </div>
      </div>
    {/snippet}
  </ClassicListGrid>
</ClassicPage>
