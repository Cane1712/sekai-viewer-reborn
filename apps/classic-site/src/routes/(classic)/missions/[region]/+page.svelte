<script lang="ts">
  import "#classic/icons/routes/missions.js";
  import { refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ResourceBox from "#classic/components/classic/ResourceBox.svelte";
  import { createClassicLabels } from "#classic/components/classic/labels.js";
  import CharacterMissionListView from "#classic/components/mission/CharacterMissionListView.svelte";
  import RewardMissionListView from "#classic/components/mission/RewardMissionListView.svelte";
  import StoryMissionsCard from "#classic/components/mission/StoryMissionsCard.svelte";
  import TitleMissionListView from "#classic/components/mission/TitleMissionListView.svelte";
  import { formatMissionSentence } from "#classic/mission-query.js";
  import { createRewardLabel } from "#classic/components/mission/reward-label.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { rememberListQuery } from "#classic/list-query-memory.svelte.js";
  import type { MissionOverviewPreview } from "#classic/server/mission-overview.js";
  import { formatCharacterMissionSentence } from "#content/lib/domain/character-growth.js";
  import type { PageProps } from "./$types";

  let { data }: PageProps = $props();
  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const labels = $derived(createClassicLabels(t, tf));
  const rewardLabel = $derived(createRewardLabel(t));
  const familyHref = (family: string): string =>
    `${resolve("/(classic)/missions/[region]", { region: data.region })}?family=${family}`;

  // The type filter and the sort of the Title, Normal and Beginner lists are remembered per
  // family.
  const rememberedFamilies = ["honorMissions", "normalMissions", "beginnerMissions"];
  rememberListQuery({
    key: (url) => {
      const family = new URLSearchParams(url.search).get("family") ?? "";
      return rememberedFamilies.includes(family)
        ? `content_site_mission_list_query_${family}`
        : null;
    },
    params: ["type", "sort_by", "sort_order"],
    context: ["family"]
  });

  // An overview row's goal: the sentence with its target filled in; story missions have no
  // text, so their target stands in, and a character mission keeps its target placeholder.
  const formatNumber = (value: number): string => value.toLocaleString(text.locale);
  const overviewSentence = (family: string, mission: MissionOverviewPreview): string => {
    if (family === "storyMissions" && mission.sentence === null) {
      return mission.requirement === null
        ? t("mission.storyUnnamed").replace("{id}", formatNumber(mission.id))
        : tf("mission.storyEpisodeGoal", { count: mission.requirement });
    }
    const sentence = mission.sentence ?? t("mission.unnamed");
    return family === "characterMissionV2s"
      ? formatCharacterMissionSentence(sentence)
      : formatMissionSentence(sentence, mission.requirement, formatNumber);
  };
</script>

{#if data.family === "honorMissions" && data.listQuery}
  <TitleMissionListView
    region={data.region}
    query={data.listQuery}
    catalogue={data.honorMissions}
    {t}
    {labels}
  />
{:else if (data.family === "normalMissions" || data.family === "beginnerMissions") && data.listQuery}
  {#key data.family}
    <RewardMissionListView
      region={data.region}
      family={data.family}
      query={data.listQuery}
      missions={data.rewardMissions}
      {t}
      {labels}
    />
  {/key}
{:else if data.family === "characterMissionV2s" && data.characterQuery}
  <CharacterMissionListView
    region={data.region}
    query={data.characterQuery}
    characters={data.characters}
    view={data.characterMissions}
    {t}
    {labels}
  />
{:else if data.family === "storyMissions" && data.storyMissions}
  <ClassicPage title={t("mission.pageTitle.storyMissions")}>
    <StoryMissionsCard
      missions={data.storyMissions}
      region={data.region}
      resourceLabel={(resourceType) => rewardLabel({ resourceType })}
      onRetry={() => void refreshAll()}
    />
  </ClassicPage>
{:else if data.family === "all" && data.overview}
  <ClassicPage title={t("mission.family.all")}>
    <div class="flex flex-col gap-4">
      {#each data.overview as entry (entry.family)}
        {@const headingId = `mission-overview-${entry.family}`}
        <section class="cv-paper-container" aria-labelledby={headingId}>
          <div class="flex flex-wrap items-center justify-between gap-2">
            <h2 id={headingId} class="cv-h6">{t(`mission.pageTitle.${entry.family}`)}</h2>
            <a class="cv-button cv-button--primary" href={familyHref(entry.family)}
              >{t("mission.viewAll")}</a
            >
          </div>
          {#await entry.summary}
            <p class="cv-body2 cv-text-secondary" role="status">{t("mission.loading")}</p>
            <ul class="cv-list" aria-hidden="true">
              {#each ["80%", "60%", "70%"] as width (width)}
                <li class="cv-list-item cv-list-item--divider">
                  <span class="cv-skeleton cv-skeleton--text block" style:width></span>
                </li>
              {/each}
            </ul>
          {:then summary}
            <p class="cv-body2 cv-text-secondary">
              {summary.total === null
                ? t("mission.totalUnavailable")
                : tf("mission.totalCount", { count: summary.total })}
            </p>
            {#if summary.loadFailed}
              <div class="cv-alert cv-alert--error mt-2" role="alert">
                <span class="cv-alert__message">{t("mission.error")}</span>
              </div>
            {:else if summary.items.length > 0}
              <ul class="cv-list">
                {#each summary.items as mission (mission.id)}
                  <li
                    class="cv-list-item cv-list-item--divider flex flex-wrap items-center justify-between gap-2"
                  >
                    <span class="cv-body2 min-w-0 flex-1 wrap-anywhere"
                      >{overviewSentence(entry.family, mission)}</span
                    >
                    {#if mission.rewards.length > 0}
                      <span class="shrink-0">
                        <ResourceBox
                          details={mission.rewards}
                          region={data.region}
                          labelOf={rewardLabel}
                          justifyContent="flex-end"
                        />
                      </span>
                    {/if}
                  </li>
                {/each}
              </ul>
            {/if}
          {/await}
        </section>
      {/each}
    </div>
  </ClassicPage>
{/if}
{#if data.family !== "all"}
  <!-- The story missions and the overview of every family, which the drawer does not list. -->
  <div class="cv-container-content flex-row flex-wrap justify-end gap-2">
    {#if data.family !== "storyMissions"}
      <a class="cv-button cv-button--primary" href={familyHref("storyMissions")}>
        {t("mission.family.storyMissions")}
      </a>
    {/if}
    <a class="cv-button cv-button--primary" href={familyHref("all")}>
      {t("mission.family.all")}
    </a>
  </div>
{/if}
