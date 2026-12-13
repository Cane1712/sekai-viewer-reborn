<script lang="ts">
  import CardFrameOverlay from "./card-frame-overlay.svelte";
  import CardGridImage from "./card-grid-image.svelte";
  import {
    CARD_LIST_SUPPORT_UNIT_BADGE_CLASS,
    CARD_LIST_TILE_COPY_CLASS,
    CARD_LIST_TILE_META_CLASS,
    CARD_LIST_TILE_TITLE_CLASS
  } from "./card-list-grid";
  import { LIST_CARD_ID_CLASS } from "./list-card-id";
  import type { CardListTileProps } from "./card-list-tile.types";
  import { isTrainedOnlyCard } from "./card-thumbnail-data";
  import CharacterAvatar from "./character-avatar.svelte";
  import UnitIconBadge from "./unit-icon-badge.svelte";

  /**
   * Catalogue card list tile: landscape card art in the in-game frame (hovering a
   * side of a trainable card shows that artwork in full), then the card ID line, the
   * title, and a row with the character and unit badge (a virtual singer card's support
   * unit is a smaller badge on the unit badge's corner). The whole card is one link.
   * Art loads once the tile scrolls into view; the frame, stars, and attribute are there
   * from the start.
   */
  let {
    href,
    ariaLabel,
    onclick,
    onkeydown,
    title,
    imageAlt,
    rarityType,
    attr,
    initialSpecialTrainingStatus = null,
    normalArt,
    trainedArt,
    characterId,
    characterName,
    characterAvatarSrc,
    unit,
    supportUnit = null,
    idText,
    linkAttributes = {},
    class: className = "",
    body
  }: CardListTileProps = $props();

  const card = $derived({ rarityType, attr, initialSpecialTrainingStatus });
  const trainable = $derived(rarityType === "rarity_3" || rarityType === "rarity_4");
  const trainedOnly = $derived(isTrainedOnlyCard(card));
  const split = $derived(trainable && !trainedOnly && normalArt !== null && trainedArt !== null);
  const artMode = $derived.by((): "trained" | "split" | "normal" | null => {
    if (trainedOnly && trainedArt) return "trained";
    if (trainable && trainedArt && normalArt) return "split";
    return normalArt ? "normal" : null;
  });

  let artVisible = $state(false);
  // Only the placeholder waits for the art: the frame, stars, and attribute are drawn at once.
  let normalSettled = $state(false);
  let trainedSettled = $state(false);
  const artSettled = $derived(
    artMode === "split"
      ? normalSettled && trainedSettled
      : artMode === "trained"
        ? trainedSettled
        : normalSettled
  );
  let gridContentNode: HTMLDivElement | null = $state(null);
  let previousArtKey: string | null = null;

  $effect.pre(() => {
    // New artwork waits for the tile to be visible again.
    const artKey = [normalArt, trainedArt]
      .map((art) => `${art?.src ?? ""}\0${art?.fallbackSrc ?? ""}`)
      .join("\0");
    if (previousArtKey !== null && previousArtKey !== artKey) {
      artVisible = false;
      normalSettled = false;
      trainedSettled = false;
    }
    previousArtKey = artKey;
  });

  $effect(() => {
    if (artVisible || !gridContentNode) {
      return;
    }

    if (typeof IntersectionObserver === "undefined") {
      artVisible = true;
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          artVisible = true;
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

<!-- eslint-disable-next-line svelte/no-navigation-without-resolve -->
<a
  {...linkAttributes}
  {href}
  class="relative isolate block size-full rounded-2xl focus:outline-none focus-visible:ring-2 focus-visible:ring-(--archive-focus-ring) focus-visible:ring-offset-2 focus-visible:ring-offset-(--archive-focus-offset)"
  aria-label={ariaLabel}
  {onclick}
  {onkeydown}
>
  <article
    class={`archive-card-item card-hover-lift card relative h-full overflow-hidden rounded-2xl border ${className}`}
  >
    {#if body}
      {@render body()}
    {:else}
      <div class="card-grid-stage">
        {#if split}
          <div class="card-grid-hover-area card-grid-hover-area-left"></div>
          <div class="card-grid-hover-area card-grid-hover-area-right"></div>
        {/if}
        <div class="card-grid-content" bind:this={gridContentNode}>
          <div class="card-grid-image-container">
            {#if artMode && artVisible}
              {#if artMode === "trained" && trainedArt}
                <CardGridImage
                  src={trainedArt.src}
                  fallbackSrc={trainedArt.fallbackSrc}
                  alt={imageAlt}
                  class="card-grid-single-image"
                  loading="lazy"
                  decoding="async"
                  bind:settled={trainedSettled}
                />
              {:else if artMode === "split" && trainedArt && normalArt}
                <div class="card-grid-split-stage">
                  <div class="card-grid-split-wrapper card-grid-split-wrapper-left">
                    <CardGridImage
                      src={normalArt.src}
                      fallbackSrc={normalArt.fallbackSrc}
                      alt={imageAlt}
                      class="card-grid-split-image card-grid-split-image-left"
                      loading="lazy"
                      decoding="async"
                      bind:settled={normalSettled}
                    />
                  </div>
                  <div class="card-grid-split-wrapper card-grid-split-wrapper-right">
                    <CardGridImage
                      src={trainedArt.src}
                      fallbackSrc={trainedArt.fallbackSrc}
                      alt={imageAlt}
                      class="card-grid-split-image card-grid-split-image-right"
                      loading="lazy"
                      decoding="async"
                      bind:settled={trainedSettled}
                    />
                  </div>
                </div>
              {:else if normalArt}
                <CardGridImage
                  src={normalArt.src}
                  fallbackSrc={normalArt.fallbackSrc}
                  alt={imageAlt}
                  class="card-grid-single-image"
                  loading="lazy"
                  decoding="async"
                  bind:settled={normalSettled}
                />
              {/if}
            {:else if !artMode}
              <div
                class="flex size-full items-center justify-center px-6 text-center text-sm opacity-70"
              >
                {title}
              </div>
            {/if}
            {#if artMode && !(artVisible && artSettled)}
              <!-- Still until the tile is in view and its art is loading. -->
              <div
                class={[
                  "skeleton absolute inset-0 rounded-[inherit]",
                  !artVisible && "animate-none"
                ]}
                aria-hidden="true"
              ></div>
            {/if}
          </div>
          <CardFrameOverlay {card} split={trainable && !trainedOnly} />
        </div>
      </div>
      <!-- Compact copy: the ID line, one title line, then the character and unit badges. -->
      <div class={`archive-card-copy ${CARD_LIST_TILE_COPY_CLASS}`}>
        <hgroup class="flex min-w-0 flex-col gap-1">
          <p class={LIST_CARD_ID_CLASS}>{idText}</p>
          <h2 class={CARD_LIST_TILE_TITLE_CLASS} data-i18n-keep>{title}</h2>
        </hgroup>
        <p class={CARD_LIST_TILE_META_CLASS}>
          {#if characterId !== null}
            <CharacterAvatar
              src={characterAvatarSrc}
              label={characterName}
              {characterId}
              variant="xs"
              class="bg-base-100"
              decorative
            />
          {/if}
          <span class="min-w-0 flex-1 truncate">{characterName}</span>
          {#if unit && supportUnit}
            <!-- The support unit is a smaller badge on the unit's lower inline-end corner;
                 the end margin keeps it inside the card. -->
            <span class="relative me-2.5 inline-flex shrink-0">
              <UnitIconBadge {unit} variant="sm" />
              <UnitIconBadge
                unit={supportUnit}
                variant="sm"
                class={CARD_LIST_SUPPORT_UNIT_BADGE_CLASS}
              />
            </span>
          {:else}
            {#if unit}
              <UnitIconBadge {unit} variant="sm" />
            {/if}
            {#if supportUnit}
              <UnitIconBadge unit={supportUnit} variant="sm" />
            {/if}
          {/if}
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

  .archive-card-copy {
    background: color-mix(in oklab, var(--archive-surface-raised) 92%, transparent);
  }

  /* After the rules it overrides, which have the same specificity. */
  @media (prefers-reduced-motion: reduce) {
    .card-grid-split-wrapper,
    .card-grid-content :global(.card-grid-rarity-stack),
    .archive-card-item {
      transition: none;
    }
  }
</style>
