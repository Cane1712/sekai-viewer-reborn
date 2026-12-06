<script lang="ts">
  import { goto } from "$app/navigation";
  import { getCardSmallAssetURL, getCardThumbnailAssetURL } from "#lib/assets/index.js";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import { formatDisplayDateTime, toTimestampMs } from "#lib/time/date-time.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import CardFrameOverlay from "#lib/components/card/CardFrameOverlay.svelte";
  import CardGridImage from "#lib/components/card/CardGridImage.svelte";
  import {
    getCardFrameLabel,
    isTrainedOnlyCard as hasTrainedOnlyArtwork,
    resolveCardTrained,
    type CardFrameLabels
  } from "#lib/components/card/card-presentation.js";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import { CardThumbnail, UnitIconBadge } from "@platform/ui-shell";
  import { resolveCardRarityCount } from "@platform/ui-shell/card-thumbnail";
  import { formatUnitFallbackLabel } from "#lib/domain/unit-profile.js";

  type CardListCardItem = {
    id: string;
    prefix: string;
    assetBundleName: string | null;
    attr: string | null;
    rarityType: string | null;
    characterId: number | null;
    characterName: string | null;
    unit: string | null;
    supportUnit: string | null;
    initialSpecialTrainingStatus: string | null;
    releaseAt: string | number | null;
    archivePublishedAt: string | number | null;
  };

  type CardListViewMode = "grid" | "agenda" | "comfy";
  type CardImageKind = "small" | "thumbnail";

  let {
    href,
    region,
    item,
    viewMode,
    idLabel,
    spoilerContentLabel,
    cardListCharacterFallback,
    cardListReleaseLabel,
    cardImageAltSuffix,
    frameLabels,
    getUnitLabel = formatUnitFallbackLabel,
    displayLocale
  }: {
    href: string;
    region: SupportedRegion;
    item: CardListCardItem;
    viewMode: CardListViewMode;
    idLabel: string;
    spoilerContentLabel: string;
    cardListCharacterFallback: string;
    cardListReleaseLabel: string;
    cardImageAltSuffix: string;
    /** Names the rarity and attribute that the frame overlay only shows as icons. */
    frameLabels: CardFrameLabels;
    /** Names a unit code for the link label, since the unit badges are icons only. */
    getUnitLabel?: (unit: string) => string;
    displayLocale: string;
  } = $props();

  const contentDisplaySettings = getContentDisplaySettings();
  const spoilerRevealAnimationMs = 180;
  let spoilerRevealed = $state(false);
  let spoilerRevealAnimating = $state(false);
  let lastSpoilerIdentity = $state("");
  let spoilerRevealTimeout: ReturnType<typeof setTimeout> | null = null;
  let visibleImageKeys = $state<Record<string, boolean>>({});
  let gridContentNode: HTMLDivElement | null = $state(null);

  const isTrainableCard = (): boolean =>
    item.rarityType === "rarity_3" || item.rarityType === "rarity_4";
  const isTrainedOnlyCard = (): boolean => hasTrainedOnlyArtwork(item);
  const hasSingleCardArtwork = (): boolean =>
    Boolean(item.assetBundleName) && (!isTrainableCard() || isTrainedOnlyCard());
  const getReleaseAt = (): string | number | null => item.releaseAt ?? item.archivePublishedAt;
  const getCardTitle = (): string => item.prefix;
  const getSupportUnit = (): string | null =>
    item.unit === "piapro" && item.supportUnit && item.supportUnit !== "none"
      ? item.supportUnit
      : null;
  const getLinkLabel = (): string => {
    const frameLabel = getCardFrameLabel(item, frameLabels);
    const unitLabels = [item.unit, getSupportUnit()]
      .filter((unit): unit is string => Boolean(unit))
      .map(getUnitLabel);
    return [`${item.prefix} ${idLabel}${item.id}`, frameLabel, ...unitLabels]
      .filter(Boolean)
      .join(", ");
  };
  const getCharacterLabel = (): string =>
    item.characterName ??
    (item.characterId !== null
      ? `${cardListCharacterFallback} ${item.characterId}`
      : cardListCharacterFallback);

  const hasSpoiler = (): boolean => {
    const releaseAtMs = toTimestampMs(getReleaseAt());
    return releaseAtMs !== null && releaseAtMs > Date.now();
  };

  const isSpoilerContentMosaicked = (): boolean =>
    hasSpoiler() && contentDisplaySettings.mosaickedSpoilerContent && !spoilerRevealed;
  const isSpoilerPlaceholderVisible = (): boolean =>
    hasSpoiler() &&
    contentDisplaySettings.mosaickedSpoilerContent &&
    (!spoilerRevealed || spoilerRevealAnimating);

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
    visibleImageKeys = {};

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

  const hasModifier = (event: MouseEvent | KeyboardEvent): boolean =>
    event.altKey || event.ctrlKey || event.metaKey || event.shiftKey;

  const handleCardClick = (event: MouseEvent): void => {
    if (!isSpoilerContentMosaicked() || hasModifier(event) || event.button !== 0) {
      return;
    }

    event.preventDefault();
    revealSpoiler();
  };

  const handleCardKeydown = (event: KeyboardEvent): void => {
    if (hasModifier(event)) {
      return;
    }

    if (event.key === "Enter") {
      if (!isSpoilerContentMosaicked()) {
        return;
      }

      event.preventDefault();
      if (!event.repeat) {
        revealSpoiler();
      }
      return;
    }

    if (event.key !== " ") {
      return;
    }

    event.preventDefault();
    if (isSpoilerContentMosaicked()) {
      if (!event.repeat) {
        revealSpoiler();
      }
      return;
    }

    if (!event.repeat) {
      void goto(href);
    }
  };

  const getPrimaryCardAssetRegion = (): SupportedRegion => "jp";
  const getFallbackCardAssetRegion = (): SupportedRegion | null =>
    region === "jp" ? null : region;

  const getSmallImageUrl = (
    trained: boolean,
    assetRegion = getPrimaryCardAssetRegion()
  ): string | null =>
    item.assetBundleName
      ? getCardSmallAssetURL(item.assetBundleName, resolveCardTrained(item, trained), assetRegion)
      : null;

  const getThumbnailImageUrl = (
    trained: boolean,
    assetRegion = getPrimaryCardAssetRegion()
  ): string | null =>
    item.assetBundleName
      ? getCardThumbnailAssetURL(
          item.assetBundleName,
          resolveCardTrained(item, trained),
          assetRegion
        )
      : null;

  const getFallbackImageUrl = (kind: CardImageKind, trained: boolean): string | null => {
    const fallbackRegion = getFallbackCardAssetRegion();
    if (!fallbackRegion) {
      return null;
    }

    return kind === "small"
      ? getSmallImageUrl(trained, fallbackRegion)
      : getThumbnailImageUrl(trained, fallbackRegion);
  };

  const markImageVisible = (key: string): void => {
    if (visibleImageKeys[key]) {
      return;
    }

    visibleImageKeys = { ...visibleImageKeys, [key]: true };
  };

  $effect(() => {
    if (visibleImageKeys.grid || !gridContentNode) {
      return;
    }

    if (typeof IntersectionObserver === "undefined") {
      markImageVisible("grid");
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          markImageVisible("grid");
          observer.disconnect();
        }
      },
      { threshold: 0.01 }
    );

    observer.observe(gridContentNode);

    return () => {
      observer.disconnect();
    };
  });
</script>

{#snippet spoilerOverlay()}
  <div
    class={`event-list-spoiler-mosaic-overlay flex size-full flex-col items-center justify-center gap-3 px-6 text-center backdrop-blur-2xl transition-opacity duration-180 ease-out ${spoilerRevealAnimating ? "opacity-0" : "opacity-100"}`}
  >
    <span
      class="flex size-9 items-center justify-center rounded-full border-2 border-error/70 text-2xl font-black leading-none text-error"
      aria-hidden="true"
    >
      !
    </span>
    <span class="text-sm font-semibold tracking-[0.12em] text-error">{spoilerContentLabel}</span>
  </div>
{/snippet}

{#snippet metaBadges(stackSupportUnit = false)}
  <div class="flex flex-wrap items-center gap-1.5">
    <span class="badge badge-sm border-none bg-base-200 font-semibold text-base-content">
      {idLabel}{item.id}
    </span>
    {#if item.unit}
      {#if item.characterId !== null}
        <CharacterAvatar
          src={getLocalCharacterThumbnailAssetURL(item.characterId)}
          label={getCharacterLabel()}
          characterId={item.characterId}
          variant="xs"
          class="bg-base-100"
          decorative
        />
      {/if}
      {#if stackSupportUnit && item.unit === "piapro" && item.supportUnit && item.supportUnit !== "none"}
        <span class="relative inline-flex shrink-0" aria-hidden="true">
          <UnitIconBadge unit={item.unit} variant="sm" />
          <UnitIconBadge
            unit={item.supportUnit}
            variant="sm"
            class="absolute -bottom-1 -right-3 scale-75 shadow-sm ring-1 ring-base-100"
          />
        </span>
      {:else}
        <UnitIconBadge unit={item.unit} variant="sm" />
      {/if}
    {/if}
    {#if !stackSupportUnit && item.unit === "piapro" && item.supportUnit && item.supportUnit !== "none"}
      <UnitIconBadge unit={item.supportUnit} variant="sm" />
    {/if}
  </div>
{/snippet}

{#snippet thumbImage(trained: boolean)}
  {@const thumbUrl = getThumbnailImageUrl(trained)}
  {@const fallbackUrl = getFallbackImageUrl("thumbnail", trained)}
  <CardThumbnail
    src={thumbUrl}
    fallbackSrc={fallbackUrl}
    alt={`${getCardTitle()} ${cardImageAltSuffix}`}
    fallbackLabel=""
    trained={resolveCardTrained(item, trained)}
    attr={item.attr}
    rarityType={item.rarityType}
    rarityCount={resolveCardRarityCount(item.rarityType)}
    showFrame={true}
    showIcons={true}
    loadMode="visible"
    maxSize={160}
    containerClass="relative overflow-hidden rounded-xl bg-base-200 aspect-square"
    imageClass="size-full object-cover"
  />
{/snippet}

{#snippet placedThumbImage(trained: boolean)}
  {#if hasSingleCardArtwork()}
    <div class="col-span-2 grid grid-cols-2 gap-2">
      <div class="col-start-1 translate-x-[calc(50%+var(--spacing))]">
        {@render thumbImage(trained)}
      </div>
    </div>
  {:else}
    {@render thumbImage(trained)}
  {/if}
{/snippet}

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
<a
  {href}
  class="relative isolate block size-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-(--archive-focus-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--archive-focus-offset)"
  aria-label={getLinkLabel()}
  onclick={handleCardClick}
  onkeydown={handleCardKeydown}
>
  <article
    class={`archive-card-item card-hover-lift card relative h-full overflow-hidden border ${viewMode === "agenda" ? "min-h-34" : ""}`}
  >
    {#if isSpoilerPlaceholderVisible()}
      <div
        class={viewMode === "grid"
          ? "archive-card-placeholder aspect-video"
          : "archive-card-placeholder min-h-32"}
      ></div>
      <div
        class={viewMode === "grid" ? "card-body gap-1 p-2.5 sm:p-3" : "card-body gap-2 p-3 sm:p-4"}
      >
        <div class="archive-card-sheen h-5 w-3/4 rounded"></div>
        <div class="archive-card-sheen h-7 w-1/2 rounded"></div>
      </div>
      <div class="absolute inset-0 z-20">
        {@render spoilerOverlay()}
      </div>
    {:else if viewMode === "agenda"}
      <div class="grid grid-cols-[8rem_1fr] gap-3 p-3 sm:grid-cols-[12rem_1fr] sm:gap-4">
        <div class="grid grid-cols-2 gap-2 self-center">
          {#if !isTrainedOnlyCard()}
            {@render placedThumbImage(false)}
          {/if}
          {#if isTrainableCard()}
            {@render placedThumbImage(true)}
          {/if}
        </div>
        <div
          class="flex min-w-0 flex-col justify-center gap-2 border-l border-(--archive-border-subtle) pl-3 sm:pl-4"
        >
          {@render metaBadges()}
          <h2 class="line-clamp-2 text-base/snug font-semibold">{getCardTitle()}</h2>
          <p class="truncate text-sm opacity-70">{getCharacterLabel()}</p>
          {#if getReleaseAt() !== null}
            <p class="text-xs opacity-55">
              {cardListReleaseLabel}: {formatDisplayDateTime(getReleaseAt(), displayLocale)}
            </p>
          {/if}
        </div>
      </div>
    {:else if viewMode === "comfy"}
      <div class="card-body items-center gap-3 p-3 sm:p-4 text-center">
        <div class="grid w-full max-w-34 grid-cols-2 gap-2">
          {#if !isTrainedOnlyCard()}
            {@render placedThumbImage(false)}
          {/if}
          {#if isTrainableCard()}
            {@render placedThumbImage(true)}
          {/if}
        </div>
        {@render metaBadges(true)}
        <h2 class="line-clamp-2 text-sm/snug font-semibold">{getCardTitle()}</h2>
        <p class="line-clamp-1 text-xs opacity-70">{getCharacterLabel()}</p>
      </div>
    {:else}
      {@const normalUrl = getSmallImageUrl(false)}
      {@const trainedUrl = getSmallImageUrl(true)}
      <div class="card-grid-stage">
        {#if isTrainableCard() && normalUrl && trainedUrl && !isTrainedOnlyCard()}
          <div class="card-grid-hover-area card-grid-hover-area-left"></div>
          <div class="card-grid-hover-area card-grid-hover-area-right"></div>
        {/if}
        <div class="card-grid-content" bind:this={gridContentNode}>
          <div class="card-grid-image-container">
            {#if isTrainedOnlyCard() && trainedUrl && visibleImageKeys.grid === true}
              <CardGridImage
                src={trainedUrl}
                fallbackSrc={getFallbackImageUrl("small", true)}
                alt={`${getCardTitle()} ${cardImageAltSuffix}`}
                class="card-grid-single-image"
                loading="lazy"
                decoding="async"
              />
            {:else if isTrainableCard() && trainedUrl && normalUrl && visibleImageKeys.grid === true}
              <div class="card-grid-split-stage">
                <div class="card-grid-split-wrapper card-grid-split-wrapper-left">
                  <CardGridImage
                    src={normalUrl}
                    fallbackSrc={getFallbackImageUrl("small", false)}
                    alt={`${getCardTitle()} ${cardImageAltSuffix}`}
                    class="card-grid-split-image card-grid-split-image-left"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
                <div class="card-grid-split-wrapper card-grid-split-wrapper-right">
                  <CardGridImage
                    src={trainedUrl}
                    fallbackSrc={getFallbackImageUrl("small", true)}
                    alt={`${getCardTitle()} ${cardImageAltSuffix}`}
                    class="card-grid-split-image card-grid-split-image-right"
                    loading="lazy"
                    decoding="async"
                  />
                </div>
              </div>
            {:else if normalUrl && visibleImageKeys.grid === true}
              <CardGridImage
                src={normalUrl}
                fallbackSrc={getFallbackImageUrl("small", false)}
                alt={`${getCardTitle()} ${cardImageAltSuffix}`}
                class="card-grid-single-image"
                loading="lazy"
                decoding="async"
              />
            {:else}
              <div
                class="flex size-full items-center justify-center px-6 text-center text-sm opacity-70"
              >
                {getCardTitle()}
              </div>
            {/if}
          </div>
          {#if visibleImageKeys.grid === true}
            <CardFrameOverlay card={item} split={isTrainableCard() && !isTrainedOnlyCard()} />
          {/if}
        </div>
      </div>
      <!-- Compact copy: one title line, then the character, unit badges, and the ID. -->
      <div class="archive-card-copy card-body gap-1 p-2.5 sm:p-3">
        <h2 class="truncate text-sm/snug font-semibold sm:text-base/snug">{getCardTitle()}</h2>
        <p class="flex min-w-0 items-center gap-1.5 text-xs text-(--archive-text-muted)">
          {#if item.characterId !== null}
            <CharacterAvatar
              src={getLocalCharacterThumbnailAssetURL(item.characterId)}
              label={getCharacterLabel()}
              characterId={item.characterId}
              variant="xs"
              class="bg-base-100"
              decorative
            />
          {/if}
          <span class="min-w-0 flex-1 truncate">{getCharacterLabel()}</span>
          {#if item.unit}
            <UnitIconBadge unit={item.unit} variant="sm" />
          {/if}
          {#if getSupportUnit()}
            <UnitIconBadge unit={getSupportUnit() ?? ""} variant="sm" />
          {/if}
          <span class="shrink-0 tabular-nums">{idLabel}{item.id}</span>
        </p>
      </div>
    {/if}
  </article>
</a>

<style>
  .card-grid-stage {
    position: relative;
    aspect-ratio: 16 / 9;
    overflow: hidden;
    background: var(--archive-surface-sunken);
  }

  .card-grid-content {
    position: absolute;
    inset: 0;
  }

  .card-grid-image-container {
    position: relative;
    width: 100%;
    height: 100%;
  }

  .card-grid-image-container :global(.card-grid-single-image) {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .card-grid-split-stage {
    position: relative;
    width: 100%;
    height: 100%;
  }

  .card-grid-split-wrapper {
    position: absolute;
    top: 0;
    height: 100%;
    overflow: hidden;
    transition: width 280ms ease-out;
  }

  :global(:root[data-low-motion]) .card-grid-split-wrapper,
  :global(:root[data-low-motion]) .card-grid-content :global(.card-grid-rarity-stack),
  :global(:root[data-low-motion]) .archive-card-item {
    transition: none;
  }

  .card-grid-split-wrapper-left {
    left: 0;
    width: 50%;
  }

  .card-grid-split-wrapper-right {
    right: 0;
    width: 50%;
  }

  .card-grid-image-container :global(.card-grid-split-image) {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .card-grid-image-container :global(.card-grid-split-image-left),
  .card-grid-image-container :global(.card-grid-split-image-right) {
    object-position: center;
  }

  .card-grid-hover-area {
    position: absolute;
    top: 0;
    width: 50%;
    height: 100%;
    z-index: 5;
  }

  .card-grid-hover-area-left {
    left: 0;
  }

  .card-grid-hover-area-right {
    right: 0;
  }

  .card-grid-content :global(.card-grid-rarity-stack) {
    transition: opacity 0.2s ease-out;
  }

  .card-grid-hover-area-left:hover ~ .card-grid-content .card-grid-split-wrapper-left {
    width: 100%;
  }

  .card-grid-hover-area-left:hover ~ .card-grid-content .card-grid-split-wrapper-right {
    width: 0;
  }

  .card-grid-hover-area-left:hover ~ .card-grid-content :global(.card-grid-rarity-stack-right) {
    opacity: 0;
  }

  .card-grid-hover-area-right:hover ~ .card-grid-content .card-grid-split-wrapper-left {
    width: 0;
  }

  .card-grid-hover-area-right:hover ~ .card-grid-content .card-grid-split-wrapper-right {
    width: 100%;
  }

  .card-grid-hover-area-right:hover ~ .card-grid-content :global(.card-grid-rarity-stack-left) {
    opacity: 0;
  }

  .archive-card-item {
    background: var(--archive-surface-raised);
    border-color: var(--archive-border-subtle);
    transition:
      border-color 180ms ease,
      box-shadow 180ms ease,
      transform 180ms ease;
  }

  .archive-card-item:hover {
    border-color: var(--archive-border-default);
    box-shadow: 0 0.5rem 1rem color-mix(in oklab, var(--archive-text-strong) 8%, transparent);
  }

  .archive-card-placeholder,
  .archive-card-sheen {
    background: var(--archive-surface-sunken);
  }

  .archive-card-copy {
    background: color-mix(in oklab, var(--archive-surface-raised) 92%, transparent);
  }
</style>
