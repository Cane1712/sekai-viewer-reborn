<!-- `src/lib/components/character/CharacterRankCard.svelte` without its card frame, for the
     character page's Game Data accordion. -->
<script lang="ts">
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import Icon from "@iconify/svelte";
  import RewardLadder from "#content/lib/components/shared/RewardLadder.svelte";
  import {
    getCharacterRankRewardDetails,
    summarizeCharacterRanks,
    type CharacterRankSummary
  } from "#content/lib/domain/character-growth.js";
  import type { CharacterRankReference } from "#content/lib/domain/mission.js";
  import { createI18nFormatter } from "#content/lib/i18n/formatter.js";

  let {
    ranks,
    region,
    locale,
    t,
    hideTitle = false
  }: {
    ranks: Promise<{ items: CharacterRankReference[]; loadFailed: boolean }>;
    region: SupportedRegion;
    locale: string;
    t: (key: string, fallback: string) => string;
    /** Visually hide the title where a tab label already names the card. */
    hideTitle?: boolean;
  } = $props();

  const formatNumber = (value: number): string =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1 }).format(value);
  const tf = $derived(createI18nFormatter(locale, (key, fallback) => t(key, fallback ?? key)));
  const resourceLabel = (resourceType: string | null): string => {
    switch (resourceType) {
      case "coin":
        return t("characterRankResource.coin", "Coins");
      case "jewel":
        return t("characterRankResource.jewel", "Crystals");
      case "material":
        return t("characterRankResource.material", "Material");
      case "honor":
        return t("characterRankResource.honor", "Title");
      case "bonds_honor":
        return t("characterRankResource.bonds_honor", "Kizuna title");
      case "virtual_coin":
        return t("characterRankResource.virtual_coin", "Virtual coins");
      case "stamp":
        return t("characterRankResource.stamp", "Stamps");
      case "avatar_costume":
        return t("characterRankResource.avatar_costume", "Avatar costumes");
      default:
        return t("characterRankReward", "Reward");
    }
  };
  const rankLabel = (rank: number | null): string =>
    t("characterRankLabel", "Rank {rank}").replace("{rank}", formatNumber(rank ?? 0));
  const headerLabel = (summary: CharacterRankSummary): string =>
    [
      tf(
        "characterRankSummary",
        { count: summary.rankCount },
        "{count, plural, one {# rank} other {# ranks}}"
      ),
      summary.maxPowerBonusRate === null
        ? null
        : t("characterRankMaxBonus", "Max power bonus +{bonus}%").replace(
            "{bonus}",
            formatNumber(summary.maxPowerBonusRate)
          )
    ]
      .filter(Boolean)
      .join(" · ");
</script>

<article class="flex min-w-0 flex-col" aria-labelledby="character-rank-title">
  <div class="flex flex-col gap-4">
    {#await ranks}
      <h2
        id="character-rank-title"
        class={hideTitle
          ? "sr-only"
          : "flex min-h-7 min-w-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"}
      >
        <Icon icon="mdi:medal-outline" class="size-4 shrink-0" aria-hidden="true" />
        <span>{t("characterRankTitle", "Character Rank")}</span>
      </h2>
      <p role="status" class="sr-only">
        {t("characterRankLoading", "Character Rank rewards are loading...")}
      </p>
      <div class="grid gap-4" aria-hidden="true">
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-5">
          {#each [0, 1, 2, 3, 4] as index (index)}
            <div class="cv-skeleton cv-skeleton--rounded grid gap-2 p-3">
              <div class="h-3 w-3/5 rounded bg-(--cv-skeleton)"></div>
              <div class="h-5 w-2/5 rounded bg-(--cv-skeleton)"></div>
            </div>
          {/each}
        </div>
        <div class="grid gap-x-8 gap-y-3 sm:grid-cols-2">
          {#each [0, 1, 2, 3, 4, 5] as index (index)}
            <div class="h-4 cv-skeleton cv-skeleton--text"></div>
          {/each}
        </div>
      </div>
    {:then result}
      {@const summary = summarizeCharacterRanks(result.items)}
      <div class="flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2
          id="character-rank-title"
          class={hideTitle
            ? "sr-only"
            : "flex min-w-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"}
        >
          <Icon icon="mdi:medal-outline" class="size-4 shrink-0" aria-hidden="true" />
          <span>{t("characterRankTitle", "Character Rank")}</span>
        </h2>
        {#if !result.loadFailed && summary.rankCount > 0}
          <p class="cv-caption cv-text-secondary ms-auto tabular-nums">
            {headerLabel(summary)}
          </p>
        {/if}
      </div>

      {#if result.loadFailed}
        <p class="cv-body2 cv-color-error" role="alert">
          {t("characterRankLoadFailed", "Character Rank rewards could not be loaded.")}
        </p>
      {:else if summary.rankCount === 0}
        <p class="cv-body2 cv-text-secondary">
          {t("characterRankEmpty", "No Character Rank rewards were found.")}
        </p>
      {:else}
        <RewardLadder
          steps={result.items}
          {summary}
          idPrefix="character-rank"
          {region}
          {locale}
          getKey={(rank) => rank.characterRank ?? 0}
          getLabel={(rank) => rankLabel(rank.characterRank)}
          getNote={(rank) =>
            rank.totalExp === null || rank.totalExp === undefined
              ? null
              : t("characterRankTotalExp", "{count} EXP total").replace(
                  "{count}",
                  formatNumber(rank.totalExp)
                )}
          getDetails={getCharacterRankRewardDetails}
          {resourceLabel}
          labels={{
            totals: t("characterRankTotalsLabel", "Rewards across all ranks"),
            milestones: t("characterRankMilestonesTitle", "Milestone ranks"),
            all: t("characterRankAllTitle", "All ranks"),
            showAll: tf(
              "characterRankShowAll",
              { count: summary.rankCount },
              "{count, plural, one {Show all # rank} other {Show all # ranks}}"
            ),
            showMilestones: t("characterRankShowMilestones", "Show milestone ranks only"),
            noRewards: t("characterRankNoRewards", "No rewards are listed.")
          }}
        />
      {/if}
    {/await}
  </div>
</article>
