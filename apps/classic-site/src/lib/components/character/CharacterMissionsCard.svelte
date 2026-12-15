<!-- `src/lib/components/character/CharacterMissionsCard.svelte` without its card frame, for the
     character page's Game Data accordion. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import CharacterMissionGrid from "#content/lib/components/mission/CharacterMissionGrid.svelte";
  import ViewAllLink from "#content/lib/components/shared/ViewAllLink.svelte";
  import { countCharacterMissionGoals } from "#content/lib/domain/character-growth.js";
  import { createI18nFormatter } from "#content/lib/i18n/formatter.js";
  import type { Mission } from "#content/lib/domain/mission.js";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";

  let {
    missions,
    region,
    locale,
    viewAllHref,
    t,
    hideTitle = false
  }: {
    missions: Promise<{ items: Mission[]; loadFailed: boolean }>;
    region: SupportedRegion;
    locale: string;
    viewAllHref: string;
    t: (key: string, fallback: string) => string;
    /** Visually hide the title where a tab label already names the card. */
    hideTitle?: boolean;
  } = $props();

  // The profile previews a few missions; the Missions page lists the rest.
  const PREVIEW_COUNT = 6;
  const formatNumber = (value: number): string => new Intl.NumberFormat(locale).format(value);
  const tf = $derived(createI18nFormatter(locale, (key, fallback) => t(key, fallback ?? key)));
  const summaryLabel = (items: Mission[]): string =>
    tf(
      "characterMissionsSummary",
      { count: items.length, goals: countCharacterMissionGoals(items) },
      "{count, plural, one {# mission} other {# missions}} · {goals, plural, one {# level goal} other {# level goals}}"
    );
  const resourceLabel = (resourceType: string | null): string =>
    resourceType === "material"
      ? t("characterMissionMaterial", "Material")
      : t("characterMissionReward", "Reward");
</script>

<article class="flex min-w-0 flex-col" aria-labelledby="character-missions-title">
  <div class="flex flex-col gap-4">
    <div class="flex min-h-7 flex-wrap items-center justify-between gap-x-3 gap-y-1">
      <h2
        id="character-missions-title"
        class={hideTitle
          ? "sr-only"
          : "flex min-w-0 items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"}
      >
        <Icon icon="mdi:playlist-check" class="size-4 shrink-0" aria-hidden="true" />
        <span>{t("characterMissionsTitle", "Character Missions")}</span>
      </h2>
      {#await missions then result}
        {#if !result.loadFailed && result.items.length > 0}
          <ViewAllLink
            href={viewAllHref}
            label={t("characterMissionsViewAll", "View all ({count})").replace(
              "{count}",
              formatNumber(result.items.length)
            )}
            class="ms-auto"
          />
        {/if}
      {/await}
    </div>

    {#await missions}
      <p role="status" class="sr-only">
        {t("characterMissionsLoading", "Character missions are loading...")}
      </p>
      <ul class="grid gap-2 lg:grid-cols-2" aria-hidden="true">
        {#each [0, 1, 2, 3, 4, 5] as index (index)}
          <li class="cv-skeleton cv-skeleton--rounded grid gap-2 p-3">
            <div class="h-4 w-4/5 rounded bg-(--cv-skeleton)"></div>
            <div class="h-3 w-2/5 rounded bg-(--cv-skeleton)"></div>
          </li>
        {/each}
      </ul>
    {:then result}
      {#if result.loadFailed}
        <p class="cv-body2 cv-color-error" role="alert">
          {t("characterMissionsLoadFailed", "Character missions could not be loaded.")}
        </p>
      {:else if result.items.length === 0}
        <p class="cv-body2 cv-text-secondary">
          {t("characterMissionsEmpty", "No character missions were found.")}
        </p>
      {:else}
        <p class="cv-caption cv-text-secondary -mt-2 tabular-nums">
          {summaryLabel(result.items)}
        </p>
        <CharacterMissionGrid
          missions={result.items.slice(0, PREVIEW_COUNT)}
          {region}
          {locale}
          labels={{
            extra: t("characterMissionExtra", "EX"),
            unnamed: t("characterMissionUnnamed", "Mission"),
            close: t("shared.action.close", "Close"),
            goalCount: (count) =>
              tf(
                "characterMissionGoalCount",
                { count },
                "{count, plural, one {# goal} other {# goals}}"
              ),
            loading: t("characterMissionLevelsLoading", "Loading level goals..."),
            error: t("characterMissionLevelsError", "Level goals could not be loaded."),
            unavailable: t(
              "characterMissionUnavailable",
              "Level goals are unavailable in this region."
            ),
            retry: t("shared.action.tryAgain", "Try again"),
            level: t("characterMissionLevel", "Level {level} · {count}"),
            exp: t("characterMissionExp", "EXP +{count}"),
            resourceLabel
          }}
        />
      {/if}
    {/await}
  </div>
</article>
