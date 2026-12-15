<script lang="ts">
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import Icon from "@iconify/svelte";
  import RewardLadder from "./RewardLadder.svelte";
  import type { Mission, MissionResourceBoxDetail } from "#content/lib/domain/mission.js";
  import { summarizeRewardLadder } from "#content/lib/domain/reward-ladder.js";
  import { getClassicText } from "#classic/i18n/text.svelte.js";

  let {
    missions,
    region,
    resourceLabel,
    onRetry
  }: {
    missions: Promise<{ items: Mission[]; loadFailed: boolean }>;
    region: SupportedRegion;
    resourceLabel: (resourceType: string | null) => string;
    onRetry?: () => void;
  } = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const tf = $derived(text.tf);
  const locale = $derived(text.locale);
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const rewardDetails = (mission: Mission): MissionResourceBoxDetail[] =>
    mission.rewards.flatMap((reward) => reward.resourceBox?.details ?? []);
  const targetLabel = (mission: Mission): string =>
    mission.requirement === null
      ? t("mission.storyUnnamed").replace("{id}", formatNumber(mission.id))
      : tf("mission.storyEpisodeGoal", { count: mission.requirement });
  const summaryLabel = (items: Mission[]): string => {
    const targets = items.flatMap((mission) =>
      mission.requirement === null ? [] : [mission.requirement]
    );
    const count = tf("mission.storyGoalCount", { count: items.length });
    if (targets.length === 0) return count;
    const range = t("mission.storyEpisodeRange")
      .replace("{from}", formatNumber(Math.min(...targets)))
      .replace("{to}", formatNumber(Math.max(...targets)));
    return `${count} · ${range}`;
  };
</script>

<section class="cv-paper-container" aria-labelledby="story-missions-title">
  <div class="flex flex-col gap-4">
    <h2
      id="story-missions-title"
      class="cv-subtitle1 cv-bold m-0 flex min-w-0 flex-wrap items-baseline justify-between gap-x-4 gap-y-1"
    >
      <span class="inline-flex min-w-0 items-center gap-2">
        <Icon
          icon="mdi:playlist-check"
          class="cv-color-primary size-6 shrink-0"
          aria-hidden="true"
        />
        <span class="wrap-anywhere">{t("mission.family.storyMissions")}</span>
      </span>
      {#await missions}
        <span class="cv-skeleton cv-skeleton--text inline-block w-28" aria-hidden="true"></span>
      {:then result}
        {#if !result.loadFailed && result.items.length > 0}
          <span class="cv-body2 cv-text-secondary font-normal tabular-nums">
            {summaryLabel(result.items)}
          </span>
        {/if}
      {/await}
    </h2>
    <!-- The data has no mission text; this rule comes from the in-game 完読ミッション announcement. -->
    <p class="cv-body2 cv-text-secondary m-0">{t("mission.storyDescription")}</p>

    {#await missions}
      <p role="status" class="sr-only">{t("mission.loading")}</p>
      <div class="flex flex-col gap-4" aria-hidden="true">
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {#each [0, 1] as index (index)}
            <span class="cv-skeleton cv-skeleton--rectangular block h-16"></span>
          {/each}
        </div>
        <div class="grid gap-x-8 gap-y-1 sm:grid-cols-2">
          {#each [0, 1, 2, 3, 4, 5] as index (index)}
            <span class="cv-skeleton cv-skeleton--text block"></span>
          {/each}
        </div>
      </div>
    {:then result}
      {#if result.loadFailed}
        <div class="cv-alert cv-alert--error" role="alert">
          <span class="cv-alert__message">{t("mission.error")}</span>
          {#if onRetry}
            <span class="cv-alert__action">
              <button type="button" class="cv-button cv-button--small" onclick={onRetry}>
                {t("shared.action.tryAgain")}
              </button>
            </span>
          {/if}
        </div>
      {:else if result.items.length === 0}
        <p class="cv-body2 cv-text-secondary m-0">{t("mission.empty")}</p>
      {:else}
        {@const summary = summarizeRewardLadder(result.items, rewardDetails)}
        <RewardLadder
          steps={result.items}
          {summary}
          idPrefix="story-missions"
          {region}
          {locale}
          getKey={(mission) => mission.id}
          getLabel={targetLabel}
          getDetails={rewardDetails}
          {resourceLabel}
          labels={{
            totals: t("mission.storyRewardTotals"),
            milestones: t("mission.storyMilestonesTitle"),
            all: t("mission.storyAllTitle"),
            showAll: tf("mission.storyShowAll", { count: result.items.length }),
            showMilestones: t("mission.storyShowMilestones"),
            noRewards: t("mission.noRewards")
          }}
        />
      {/if}
    {/await}
  </div>
</section>
