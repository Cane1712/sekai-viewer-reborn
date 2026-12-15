<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { goto } from "$app/navigation";
  import { getCardSmallAssetURL, getCardThumbnailAssetURL } from "#lib/assets/index.js";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import { formatDisplayDateTime, toTimestampMs } from "#lib/time/date-time.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { getComposedCardThumbnailURL } from "#lib/composed-image.js";
  import {
    getCardFrameLabel,
    isTrainedOnlyCard as hasTrainedOnlyArtwork,
    resolveCardTrained,
    type CardFrameLabels
  } from "#lib/components/card/card-presentation.js";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import {
    CARD_LIST_SUPPORT_UNIT_BADGE_CLASS,
    CARD_LIST_TILE_COPY_CLASS,
    CARD_LIST_TILE_META_PLACEHOLDER_CLASS,
    LIST_CARD_ID_CLASS,
    CARD_LIST_TILE_TITLE_CLASS,
    CardListTile,
    CardThumbnail,
    UnitIconBadge
  } from "@platform/ui-shell";
  import { resolveCardRarityCount } from "@platform/ui-shell/card-thumbnail";
  import { formatUnitFallbackLabel } from "#lib/domain/unit-profile.js";
  import {
    CARD_LIST_AGENDA_CARD_CLASS,
    CARD_LIST_AGENDA_COPY_CLASS,
    CARD_LIST_AGENDA_ROW_CLASS,
    CARD_LIST_AGENDA_THUMBS_CLASS,
    CARD_LIST_COMFY_BODY_CLASS,
    CARD_LIST_COMFY_THUMBS_CLASS
  } from "#lib/styles/card-list.js";

  const dateTimeFormat = getDateTimeFormatContext();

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
  type CardArt = { src: string; fallbackSrc: string | null };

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
    supportUnitLabel,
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
    /** Prefixes the support unit's name in the link label ("Support unit: …"). */
    supportUnitLabel: string;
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
    const supportUnit = getSupportUnit();
    const unitLabels = [
      item.unit ? getUnitLabel(item.unit) : null,
      supportUnit ? `${supportUnitLabel}: ${getUnitLabel(supportUnit)}` : null
    ];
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

  const getSmallArt = (trained: boolean): CardArt | null => {
    const src = getSmallImageUrl(trained);
    return src ? { src, fallbackSrc: getFallbackImageUrl("small", trained) } : null;
  };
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

{#snippet metaBadges()}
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
      {@const supportUnit = getSupportUnit()}
      {#if supportUnit}
        <!-- The support unit sits on the unit badge's corner, as on the grid tile. -->
        <span class="relative me-2.5 inline-flex shrink-0" aria-hidden="true">
          <UnitIconBadge unit={item.unit} variant="sm" />
          <UnitIconBadge
            unit={supportUnit}
            variant="sm"
            class={CARD_LIST_SUPPORT_UNIT_BADGE_CLASS}
          />
        </span>
      {:else}
        <UnitIconBadge unit={item.unit} variant="sm" />
      {/if}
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
    composedSrc={getComposedCardThumbnailURL(item, region, resolveCardTrained(item, trained))}
    showFrame={true}
    showIcons={true}
    loadMode="visible"
    maxSize={160}
    containerClass="relative overflow-hidden rounded-lg bg-base-200 aspect-square"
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

{#snippet otherBody()}
  {#if isSpoilerPlaceholderVisible()}
    <div
      class={viewMode === "grid"
        ? "archive-card-placeholder aspect-video"
        : "archive-card-placeholder min-h-32"}
    ></div>
    {#if viewMode === "grid"}
      <!-- The grid tile's copy: the ID line, the title, and the character row. -->
      <div class={CARD_LIST_TILE_COPY_CLASS}>
        <div class={`archive-card-sheen h-lh w-12 rounded ${LIST_CARD_ID_CLASS}`}></div>
        <div class={`archive-card-sheen h-lh w-3/4 rounded ${CARD_LIST_TILE_TITLE_CLASS}`}></div>
        <div class={`archive-card-sheen ${CARD_LIST_TILE_META_PLACEHOLDER_CLASS}`}></div>
      </div>
    {:else}
      <div class="card-body gap-2 p-3 sm:p-4">
        <div class="archive-card-sheen h-5 w-3/4 rounded"></div>
        <div class="archive-card-sheen h-7 w-1/2 rounded"></div>
      </div>
    {/if}
    <div class="absolute inset-0 z-20">
      {@render spoilerOverlay()}
    </div>
  {:else if viewMode === "agenda"}
    <div class={CARD_LIST_AGENDA_ROW_CLASS}>
      <div class={CARD_LIST_AGENDA_THUMBS_CLASS}>
        {#if !isTrainedOnlyCard()}
          {@render placedThumbImage(false)}
        {/if}
        {#if isTrainableCard()}
          {@render placedThumbImage(true)}
        {/if}
      </div>
      <div class={CARD_LIST_AGENDA_COPY_CLASS}>
        {@render metaBadges()}
        <h2 class="line-clamp-2 text-base/snug font-semibold" data-i18n-keep>
          {getCardTitle()}
        </h2>
        <p class="truncate text-sm opacity-70">{getCharacterLabel()}</p>
        {#if getReleaseAt() !== null}
          <p class="text-xs opacity-55">
            {cardListReleaseLabel}: {formatDisplayDateTime(
              getReleaseAt(),
              displayLocale,
              dateTimeFormat
            )}
          </p>
        {/if}
      </div>
    </div>
  {:else if viewMode === "comfy"}
    <div class={CARD_LIST_COMFY_BODY_CLASS}>
      <div class={CARD_LIST_COMFY_THUMBS_CLASS}>
        {#if !isTrainedOnlyCard()}
          {@render placedThumbImage(false)}
        {/if}
        {#if isTrainableCard()}
          {@render placedThumbImage(true)}
        {/if}
      </div>
      {@render metaBadges()}
      <h2 class="line-clamp-2 text-sm/snug font-semibold" data-i18n-keep>{getCardTitle()}</h2>
      <p class="line-clamp-1 text-xs opacity-70">{getCharacterLabel()}</p>
    </div>
  {/if}
{/snippet}

<CardListTile
  {href}
  ariaLabel={getLinkLabel()}
  onclick={handleCardClick}
  onkeydown={handleCardKeydown}
  title={getCardTitle()}
  imageAlt={`${getCardTitle()} ${cardImageAltSuffix}`}
  rarityType={item.rarityType}
  attr={item.attr}
  initialSpecialTrainingStatus={item.initialSpecialTrainingStatus}
  normalArt={getSmallArt(false)}
  trainedArt={getSmallArt(true)}
  characterId={item.characterId}
  characterName={getCharacterLabel()}
  characterAvatarSrc={item.characterId !== null
    ? getLocalCharacterThumbnailAssetURL(item.characterId)
    : null}
  unit={item.unit}
  supportUnit={getSupportUnit()}
  idText={`${idLabel}${item.id}`}
  class={viewMode === "agenda" ? CARD_LIST_AGENDA_CARD_CLASS : ""}
  body={viewMode === "grid" && !isSpoilerPlaceholderVisible() ? undefined : otherBody}
/>

<style>
  .archive-card-placeholder,
  .archive-card-sheen {
    background: var(--archive-surface-sunken);
  }
</style>
