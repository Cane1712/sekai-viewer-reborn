<script lang="ts">
  import type { MusicDetail } from "#lib/domain/music-detail.js";
  import {
    getMusicDifficultyClass,
    getNoteCountShare,
    sortByMusicDifficulty
  } from "#lib/domain/music-difficulty.js";
  import { getMusicChartPreviewAssetURL } from "#lib/assets/index.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import Icon from "@iconify/svelte";

  let {
    music,
    region,
    chartRegion,
    displayLocale,
    difficultyLabel,
    levelLabel,
    noteCountLabel,
    chartPreviewLabel,
    chartPreviewLinkLabel,
    opensInNewWindowLabel,
    noDifficulties,
    getDifficultyLabel
  }: {
    music: MusicDetail;
    region: SupportedRegion;
    /** The region whose chart preview the links open (`getMusicChartPreviewRegion`). */
    chartRegion: SupportedRegion;
    displayLocale: string;
    difficultyLabel: string;
    levelLabel: string;
    noteCountLabel: string;
    chartPreviewLabel: string;
    /** Contains `{difficulty}`, such as "{difficulty} chart preview". */
    chartPreviewLinkLabel: string;
    opensInNewWindowLabel: string;
    noDifficulties: string;
    getDifficultyLabel: (value: string) => string;
  } = $props();

  const sortedDifficulties = $derived(sortByMusicDifficulty(music.difficulties));
  const maxNoteCount = $derived(
    Math.max(0, ...sortedDifficulties.map((difficulty) => difficulty.noteCount))
  );
  const formatCount = (value: number): string => {
    try {
      return new Intl.NumberFormat(displayLocale || undefined).format(value);
    } catch {
      return String(value);
    }
  };
  const getChartLinkName = (difficulty: string): string =>
    `${chartPreviewLinkLabel.replace("{difficulty}", getDifficultyLabel(difficulty))} (${opensInNewWindowLabel})`;
  const titleId = $derived(`music-difficulty-title-${region}-${music.id}`);
</script>

<section class="card content-card-shell shadow-sm" aria-labelledby={titleId}>
  <!-- Container queries: the card is full width below lg and the narrower column from lg. -->
  <div class="@container card-body gap-3 p-3 sm:p-5">
    <h2
      id={titleId}
      class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"
    >
      <Icon icon="mdi:chart-bar" class="size-4 shrink-0 translate-y-[0.5px]" aria-hidden="true" />
      <span>{difficultyLabel}</span>
    </h2>

    {#if sortedDifficulties.length > 0}
      <div data-swipe-region-skip class="overflow-x-auto">
        <table class="w-full text-sm" aria-labelledby={titleId}>
          <thead>
            <tr>
              <th scope="col" class="p-0"><span class="sr-only">{difficultyLabel}</span></th>
              <th scope="col" class="p-0"><span class="sr-only">{levelLabel}</span></th>
              <td class="hidden p-0 @sm:table-cell" aria-hidden="true"></td>
              <th scope="col" class="p-0"><span class="sr-only">{noteCountLabel}</span></th>
              <th scope="col" class="p-0"><span class="sr-only">{chartPreviewLabel}</span></th>
            </tr>
          </thead>
          <tbody>
            {#each sortedDifficulties as diff (diff.difficulty)}
              <tr
                class="border-t border-(--archive-border-subtle) first:border-t-0"
                data-testid="music-difficulty-row"
              >
                <th
                  scope="row"
                  class="py-2 pe-3 text-start text-xs font-extrabold uppercase tracking-wider whitespace-nowrap text-(--archive-text-strong)"
                >
                  {getDifficultyLabel(diff.difficulty)}
                </th>
                <td class="py-2 pe-3">
                  <span
                    class={`music-difficulty-badge badge h-8 min-w-12 justify-center rounded-lg border-0 px-2 text-lg font-extrabold tabular-nums ${getMusicDifficultyClass(diff.difficulty)}`}
                  >
                    {diff.playLevel}
                  </span>
                </td>
                <td class="hidden w-full py-2 pe-3 @sm:table-cell">
                  <!-- Relative note count; the number beside it carries the value. The bar takes the width the other columns leave. -->
                  <div class="h-1.5 min-w-12 rounded-full bg-base-content/10" aria-hidden="true">
                    <div
                      class="h-full rounded-full bg-base-content/45"
                      style:width={`${getNoteCountShare(diff.noteCount, maxNoteCount)}%`}
                    ></div>
                  </div>
                </td>
                <td
                  class="w-full py-2 pe-2 text-end whitespace-nowrap tabular-nums text-(--archive-text-muted) @sm:w-auto"
                >
                  <span class="font-semibold text-(--archive-text-strong)"
                    >{formatCount(diff.noteCount)}</span
                  >
                  {noteCountLabel}
                </td>
                <td class="py-1 text-end">
                  <a
                    href={getMusicChartPreviewAssetURL(chartRegion, music.id, diff.difficulty)}
                    target="_blank"
                    rel="noopener noreferrer"
                    class="btn btn-ghost btn-sm min-h-11 min-w-11 shrink-0 flex-nowrap gap-1 px-2 font-semibold whitespace-nowrap text-primary"
                    aria-label={getChartLinkName(diff.difficulty)}
                    title={getChartLinkName(diff.difficulty)}
                  >
                    <Icon icon="mdi:eye-outline" class="size-4 shrink-0" aria-hidden="true" />
                    <!-- The label shows only where the row has room for it; the icon stands alone otherwise. -->
                    <span class="hidden whitespace-nowrap @xl:inline">{chartPreviewLabel}</span>
                    <Icon
                      icon="mdi:open-in-new"
                      class="hidden size-3.5 shrink-0 opacity-70 @xl:inline"
                      aria-hidden="true"
                    />
                  </a>
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    {:else}
      <p class="text-sm opacity-60">{noDifficulties}</p>
    {/if}
  </div>
</section>
