<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { getMusicAssetServer, getMusicJacketAssetURL } from "#lib/assets/index.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import { toTimestampMs } from "#lib/time/date-time.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import { formatRegionList, type SupportedRegion } from "#lib/domain/regions.js";
  import { formatShortDate } from "#lib/domain/home-latest.js";
  import { getMusicDifficultyClass, sortByMusicDifficulty } from "#lib/domain/music-difficulty.js";
  import { MUSIC_LIST_AGENDA_ROW_CLASS } from "#lib/styles/music-list.js";
  import { LIST_CARD_ID_CLASS } from "@platform/ui-shell";

  const dateTimeFormat = getDateTimeFormatContext();

  type MusicListItem = {
    id: string;
    title: string;
    assetBundleName: string | null;
    categories: string[];
    tags: string[];
    composer: string | null;
    difficultyLevels: { difficulty: string; level: string }[];
    publishedAt: string | number | null;
    availableRegions?: string[];
    regionLimited?: boolean;
  };

  let {
    href,
    region,
    item,
    viewMode,
    uiLocale,
    idLabel,
    jacketAltSuffix,
    spoilerContentLabel,
    regionLimitedLabel,
    regionLimitedHint,
    getCategoryLabel,
    getTagLabel,
    getDifficultyLabel
  }: {
    href: string;
    region: SupportedRegion;
    item: MusicListItem;
    viewMode: "grid" | "agenda";
    uiLocale: string;
    idLabel: string;
    jacketAltSuffix: string;
    spoilerContentLabel: string;
    regionLimitedLabel: string;
    regionLimitedHint: string;
    getCategoryLabel: (value: string) => string;
    getTagLabel: (value: string) => string;
    getDifficultyLabel: (value: string) => string;
  } = $props();

  const contentDisplaySettings = getContentDisplaySettings();
  const spoilerRevealAnimationMs = 180;
  let spoilerRevealed = $state(false);
  let spoilerRevealAnimating = $state(false);
  let lastSpoilerIdentity = $state("");
  let spoilerRevealTimeout: ReturnType<typeof setTimeout> | null = null;

  const hasSpoiler = (): boolean => {
    const publishedAtMs = toTimestampMs(item.publishedAt);
    return publishedAtMs !== null && publishedAtMs > Date.now();
  };

  const isSpoilerPlaceholderVisible = (): boolean =>
    hasSpoiler() &&
    contentDisplaySettings.mosaickedSpoilerContent &&
    (!spoilerRevealed || spoilerRevealAnimating);

  const isSpoilerContentMosaicked = (): boolean =>
    hasSpoiler() && contentDisplaySettings.mosaickedSpoilerContent && !spoilerRevealed;

  const clearSpoilerRevealTimeout = (): void => {
    if (spoilerRevealTimeout === null) {
      return;
    }

    clearTimeout(spoilerRevealTimeout);
    spoilerRevealTimeout = null;
  };

  $effect(() => {
    const nextSpoilerIdentity = `${region}:${item.id}`;
    if (lastSpoilerIdentity === nextSpoilerIdentity) {
      return;
    }

    clearSpoilerRevealTimeout();
    lastSpoilerIdentity = nextSpoilerIdentity;
    spoilerRevealed = false;
    spoilerRevealAnimating = false;

    return clearSpoilerRevealTimeout;
  });

  const revealSpoiler = (): void => {
    if (!isSpoilerContentMosaicked()) {
      return;
    }

    spoilerRevealAnimating = true;
    clearSpoilerRevealTimeout();
    spoilerRevealTimeout = setTimeout(() => {
      spoilerRevealed = true;
      spoilerRevealAnimating = false;
      spoilerRevealTimeout = null;
    }, spoilerRevealAnimationMs);
  };

  const handleCardClick = (event: MouseEvent): void => {
    if (!isSpoilerContentMosaicked()) {
      return;
    }

    event.preventDefault();
    revealSpoiler();
  };

  const sortedDifficultyLevels = $derived(sortByMusicDifficulty(item.difficultyLevels));
  const idText = $derived(`${idLabel}${item.id}`);
  const releaseDate = $derived(formatShortDate(item.publishedAt, uiLocale, dateTimeFormat));
  // The agenda row's meta line is `#id · release date`; the grid tile puts the ID above the title.
  const metaLine = $derived([idText, releaseDate].filter(Boolean).join(" · "));
  // "Exclusive · EN / TW" for a song that is not on the JP server.
  const regionLimitedText = $derived(
    item.regionLimited
      ? [regionLimitedLabel, formatRegionList(item.availableRegions ?? [])]
          .filter(Boolean)
          .join(" · ")
      : null
  );
  // The link's own label replaces its content for assistive tech, so it names the tag too.
  const linkLabel = $derived(
    [`${item.title} ${idText}`, regionLimitedText, regionLimitedText && regionLimitedHint]
      .filter(Boolean)
      .join(", ")
  );
  const REGION_LIMITED_BADGE_CLASS = "badge badge-sm badge-info font-semibold";
</script>

{#snippet spoilerOverlay()}
  <div
    class={`event-list-spoiler-mosaic-overlay absolute inset-0 z-10 flex size-full flex-col items-center justify-center gap-3 px-6 text-center backdrop-blur-2xl transition-opacity duration-180 ease-out ${spoilerRevealAnimating ? "opacity-0" : "opacity-100"}`}
    aria-hidden="true"
  >
    <div
      class="flex size-9 items-center justify-center rounded-full border-2 border-error/70 text-2xl/none font-black text-error"
    >
      !
    </div>
    <span class="text-sm font-semibold tracking-[0.12em] text-error">{spoilerContentLabel}</span>
  </div>
{/snippet}

{#snippet difficultyPills()}
  {#if sortedDifficultyLevels.length > 0}
    <div class="flex flex-wrap gap-1" data-testid="music-list-levels">
      {#each sortedDifficultyLevels as difficultyLevel (difficultyLevel.difficulty)}
        <!-- The title names the difficulty, so the level does not rely on its colour alone. -->
        <span
          title={`${getDifficultyLabel(difficultyLevel.difficulty)} ${difficultyLevel.level}`}
          class={`music-difficulty-badge badge badge-sm h-5 min-w-6 rounded-md border-0 px-1 text-xs font-extrabold tabular-nums ${getMusicDifficultyClass(difficultyLevel.difficulty)}`}
        >
          {difficultyLevel.level}
        </span>
      {/each}
    </div>
  {/if}
{/snippet}

<a
  {href}
  class="relative isolate block size-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 focus-visible:ring-offset-base-100"
  aria-label={linkLabel}
  onclick={handleCardClick}
>
  <article
    class="card-hover-lift card content-card-shell relative h-full overflow-hidden shadow-sm"
  >
    {#if isSpoilerPlaceholderVisible()}
      {@render spoilerOverlay()}
    {/if}
    {#if viewMode === "agenda"}
      <div class={MUSIC_LIST_AGENDA_ROW_CLASS}>
        {#if isSpoilerPlaceholderVisible()}
          <div class="aspect-square rounded-xl bg-base-200/60"></div>
        {:else if item.assetBundleName}
          <AssetImage
            src={getMusicJacketAssetURL(
              item.assetBundleName,
              getMusicAssetServer(region, item.availableRegions)
            )}
            alt={`${item.title} ${jacketAltSuffix}`}
            imageClass="h-full w-full object-cover"
            buttonClass="block aspect-square w-full overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
            loadMode="visible"
          />
        {:else}
          <div class="aspect-square rounded-xl bg-(--archive-surface-sunken)"></div>
        {/if}
        <div class="flex min-w-0 flex-col justify-center gap-1.5">
          {#if isSpoilerPlaceholderVisible()}
            <div class="h-11 rounded-lg bg-base-200/60"></div>
            <div class="h-4 rounded bg-base-200/60"></div>
            <div class="h-5 w-24 rounded-full bg-base-200/60"></div>
          {:else}
            <h2
              class="line-clamp-2 font-bold leading-snug text-(--archive-text-strong)"
              data-i18n-keep
            >
              {item.title}
            </h2>
            {#if item.composer}
              <p class="truncate text-sm text-(--archive-text-muted)">{item.composer}</p>
            {/if}
            <p class="truncate text-xs text-(--archive-text-muted) tabular-nums">{metaLine}</p>
            {@render difficultyPills()}
            {#if regionLimitedText || item.tags.length > 0 || item.categories.length > 0}
              <div class="flex flex-wrap gap-1">
                {#if regionLimitedText}
                  <span
                    class={REGION_LIMITED_BADGE_CLASS}
                    title={regionLimitedHint}
                    data-testid="music-region-limited"
                    >{regionLimitedText}<span class="sr-only">, {regionLimitedHint}</span></span
                  >
                {/if}
                {#each item.tags as tag (`music-tag:${tag}`)}
                  <span class="badge badge-sm badge-soft badge-primary font-semibold">
                    {getTagLabel(tag)}
                  </span>
                {/each}
                {#each item.categories as category (`music-category:${category}`)}
                  <span
                    class="badge badge-sm border-base-content/25 bg-base-100/80 font-semibold text-base-content"
                  >
                    {getCategoryLabel(category)}
                  </span>
                {/each}
              </div>
            {/if}
          {/if}
        </div>
      </div>
    {:else}
      <div class="relative aspect-square overflow-hidden bg-(--archive-surface-sunken)">
        {#if isSpoilerPlaceholderVisible()}
          <div class="size-full bg-base-200/60"></div>
        {:else if item.assetBundleName}
          <AssetImage
            src={getMusicJacketAssetURL(
              item.assetBundleName,
              getMusicAssetServer(region, item.availableRegions)
            )}
            alt={`${item.title} ${jacketAltSuffix}`}
            imageClass="h-full w-full object-cover"
            buttonClass="block h-full w-full overflow-hidden"
            loadMode="visible"
          />
        {/if}
        {#if regionLimitedText && !isSpoilerPlaceholderVisible()}
          <!-- Over the jacket, so the tile keeps the height of the others and its skeleton. -->
          <span
            class={`${REGION_LIMITED_BADGE_CLASS} absolute top-1.5 left-1.5 max-w-[calc(100%-0.75rem)]`}
            title={regionLimitedHint}
            data-testid="music-region-limited"
          >
            <span class="truncate">{regionLimitedText}</span><span class="sr-only"
              >, {regionLimitedHint}</span
            >
          </span>
        {/if}
      </div>
      {#if !isSpoilerPlaceholderVisible()}
        <div class="flex min-w-0 flex-col gap-1 p-2.5 sm:p-3">
          <hgroup class="flex min-w-0 flex-col gap-1">
            <p class={LIST_CARD_ID_CLASS}>{idText}</p>
            <h2 class="truncate text-sm/snug font-bold text-(--archive-text-strong)" data-i18n-keep>
              {item.title}
            </h2>
          </hgroup>
          {#if item.composer}
            <p class="truncate text-xs text-(--archive-text-muted)">{item.composer}</p>
          {/if}
          <!-- One line tall even without a date, so the pills keep their place. -->
          <p class="h-lh truncate text-xs text-(--archive-text-muted) tabular-nums">
            {releaseDate}
          </p>
          <div class="mt-1">{@render difficultyPills()}</div>
        </div>
      {/if}
    {/if}
  </article>
</a>
