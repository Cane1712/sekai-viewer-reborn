<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { asset, resolve } from "$app/paths";
  import type { GalleryDialogLabels } from "@platform/ui-shell";
  import { getCardFullAssetURL, getCardThumbnailAssetURL } from "#lib/assets/index.js";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import { getDynamicStaticAssetURL } from "#lib/assets/static.js";
  import {
    getCardAttrIconPath,
    type CardFrameLabels
  } from "#lib/components/card/card-presentation.js";
  import CardDetailGalleryDialog, {
    type CardGalleryAssetLabels
  } from "#lib/components/card/CardDetailGalleryDialog.svelte";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";
  import DetailHeroStage from "#lib/components/shared/DetailHeroStage.svelte";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import type { CardDetail } from "#lib/domain/card-detail.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { getComposedCardThumbnailURL } from "#lib/composed-image.js";
  import { resolveCanonicalUnitSlug } from "#lib/domain/unit-icon.js";
  import { formatUnitFallbackLabel } from "#lib/domain/unit-profile.js";
  import { formatDisplayDateTime } from "#lib/time/date-time.js";
  import { CardThumbnail, ImagePreviewDialog, UnitIconBadge } from "@platform/ui-shell";
  import { resolveCardRarityCount } from "@platform/ui-shell/card-thumbnail";
  import { STAGE_CONTENT_CLASS, STAGE_TITLE_CLASS } from "#lib/styles/stage-card.js";

  const dateTimeFormat = getDateTimeFormatContext();

  export type CardAssetTab = "normal" | "trained";

  let {
    card,
    region,
    uiLocale,
    unitProfiles,
    activeTab = $bindable<CardAssetTab>("normal"),
    labels
  }: {
    card: CardDetail;
    region: SupportedRegion;
    uiLocale: string;
    /** Streamed unit names; the formatted unit code stands in until they arrive or if they fail. */
    unitProfiles: Promise<Record<string, string>> | Record<string, string>;
    /** The normal or trained art, shown both as the backdrop and in the framed thumbnail. */
    activeTab?: CardAssetTab;
    labels: {
      type: string;
      release: string;
      frame: CardFrameLabels;
      normal: string;
      trained: string;
      imageUnavailable: string;
      cardImageAltSuffix: string;
      /** The art button's action, e.g. "Enlarge card art". */
      enlarge: string;
      /** Names the normal/trained switch. */
      artVersion: string;
      close: string;
      galleryButton: string;
      galleryTitle: string;
      galleryLoading: string;
      gallery: GalleryDialogLabels;
      galleryAssets: CardGalleryAssetLabels;
    };
  } = $props();

  const previewFormatOptions = ["webp", "png"];
  const THUMBNAIL_FRAME_CLASS = "size-20 shrink-0 md:size-24";
  let previewOpen = $state(false);
  let galleryOpen = $state(false);

  const isTrainableCard = (): boolean =>
    card.rarityType === "rarity_3" || card.rarityType === "rarity_4";
  const isTrainedOnlyCard = (): boolean =>
    card.initialSpecialTrainingStatus === "done" && isTrainableCard();
  const availableTabs = $derived.by<CardAssetTab[]>(() => {
    const tabs: CardAssetTab[] = [];
    if (!isTrainedOnlyCard()) tabs.push("normal");
    if (isTrainableCard()) tabs.push("trained");
    return tabs.length > 0 ? tabs : ["normal"];
  });
  const resolvedTab = $derived(availableTabs.includes(activeTab) ? activeTab : availableTabs[0]!);
  const trained = $derived(resolvedTab === "trained");
  const hasTablist = $derived(availableTabs.length > 1);
  const uid = $props.id();
  const tabId = (tab: CardAssetTab): string => `${uid}-tab-${tab}`;
  const panelId = `${uid}-panel`;
  const handleTabKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, availableTabs.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = availableTabs[nextIndex]!;
    activeTab = nextTab;
    document.getElementById(tabId(nextTab))?.focus();
  };
  const getTabClass = (tab: CardAssetTab): string =>
    `tab min-h-11 min-w-0 flex-1 rounded-lg border border-transparent px-3 text-xs font-semibold whitespace-nowrap transition-colors sm:text-sm ${
      resolvedTab === tab
        ? "tab-active border-primary/45 bg-primary text-primary-content shadow-sm"
        : "text-(--archive-text-muted) hover:bg-(--archive-surface-raised)"
    }`;

  // The art behind the text is the unframed full illustration; the framed thumbnail in the
  // text column keeps the in-game frame, stars, and attribute on screen.
  const fullArtUrl = $derived(
    card.assetBundleName ? getCardFullAssetURL(card.assetBundleName, trained, "jp") : null
  );
  const thumbnailUrl = $derived(
    card.assetBundleName ? getCardThumbnailAssetURL(card.assetBundleName, trained, "jp") : null
  );
  const artAlt = $derived(`${card.title} ${labels.cardImageAltSuffix}`);

  $effect(() => {
    if (card.id || region || activeTab) {
      previewOpen = false;
      galleryOpen = false;
    }
  });

  const titleId = $derived(`card-hero-${region}-${card.id}`);
  const formatLabel = (value: string | null): string | null =>
    value
      ?.replaceAll("_", " ")
      .split(" ")
      .filter(Boolean)
      .map((segment) => segment.slice(0, 1).toUpperCase() + segment.slice(1))
      .join(" ") || null;
  const supplyType = $derived(formatLabel(card.cardSupplyType));

  const characterName = $derived.by(() => {
    const character = card.character;
    if (!character) return null;
    const parts = [character.firstName, character.givenName].filter(Boolean);
    return parts.length > 0 ? parts.join(" ") : character.id !== null ? String(character.id) : null;
  });
  const characterId = $derived(card.character?.id ?? null);
  const characterHref = $derived(
    typeof characterId === "number" && Number.isInteger(characterId) && characterId > 0
      ? resolve("/character/[region]/[id]", { region, id: String(characterId) })
      : null
  );

  const unit = $derived(card.character?.unit?.trim().toLowerCase() || null);
  const canonicalUnit = $derived(unit ? resolveCanonicalUnitSlug(unit) : null);
  const unitHref = $derived(
    canonicalUnit ? resolve("/unit/[region]/[unit]", { region, unit: canonicalUnit }) : null
  );

  const attrIconPath = $derived(getCardAttrIconPath(card.attr));
  const attrName = $derived(
    card.attr && Object.hasOwn(labels.frame.attr, card.attr) ? labels.frame.attr[card.attr] : null
  );
  const rarityName = $derived(
    card.rarityType && Object.hasOwn(labels.frame.rarity, card.rarityType)
      ? labels.frame.rarity[card.rarityType]
      : formatLabel(card.rarityType)
  );
  const rarityIconUrls = $derived.by(() => {
    const count = resolveCardRarityCount(card.rarityType);
    const iconUrl = asset(
      card.rarityType === "rarity_birthday"
        ? "card_rarity/rarity_birthday.png"
        : "card_rarity/rarity_star_normal.png"
    );
    return Array.from({ length: count }, () => iconUrl);
  });
  const releaseAt = $derived(card.releaseAt ?? card.archivePublishedAt);

  const chipClass =
    "badge h-8 gap-1.5 border-(--archive-border-subtle) bg-(--archive-surface-sunken) px-2.5 font-semibold text-(--archive-text-default)";
  const linkClass =
    "inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--archive-focus-ring)";
</script>

{#snippet thumbnail()}
  <!-- Decorative beside the heading and the tab that labels it; the art button names the card art. -->
  <CardThumbnail
    src={thumbnailUrl}
    alt=""
    fallbackLabel=""
    {trained}
    attr={card.attr}
    rarityType={card.rarityType}
    rarityCount={resolveCardRarityCount(card.rarityType)}
    composedSrc={getComposedCardThumbnailURL(card, region, trained)}
    loadMode="immediate"
    maxSize={null}
    containerClass="relative aspect-square overflow-hidden rounded-lg bg-(--archive-surface-sunken)"
  />
{/snippet}

<svelte:head>
  <!-- Starts the backdrop art fetch from the document head on a server-rendered load. -->
  {#if fullArtUrl}
    <link rel="preload" as="image" href={fullArtUrl} fetchpriority="high" />
  {/if}
</svelte:head>

<DetailHeroStage
  {titleId}
  testId="card-detail-hero"
  art={fullArtUrl
    ? { backdrop: fullArtUrl, positionClass: "object-[50%_25%] md:object-[65%_30%]" }
    : null}
  backdropAction={{ label: labels.enlarge, onclick: () => (previewOpen = true) }}
  gallery={card.assetBundleName
    ? { label: labels.galleryButton, onclick: () => (galleryOpen = true) }
    : null}
  contentClass={STAGE_CONTENT_CLASS}
>
  <div class="flex items-center gap-3 md:gap-4">
    <!-- The framed thumbnail follows the normal/trained switch, like the art behind it. -->
    {#if hasTablist}
      <div
        id={panelId}
        role="tabpanel"
        aria-labelledby={tabId(resolvedTab)}
        tabindex="0"
        class={THUMBNAIL_FRAME_CLASS}
        data-testid="card-detail-thumbnail"
      >
        {@render thumbnail()}
      </div>
    {:else}
      <div class={THUMBNAIL_FRAME_CLASS} data-testid="card-detail-thumbnail">
        {@render thumbnail()}
      </div>
    {/if}
    <div class="flex min-w-0 flex-wrap items-center gap-2">
      <span
        class="badge badge-sm border-(--archive-border-subtle) bg-(--archive-surface-overlay) font-bold text-(--archive-text-default) tabular-nums"
        >#{card.id}</span
      >
      {#if supplyType}
        <span
          class="badge badge-sm border-(--archive-border-subtle) bg-(--archive-surface-overlay) font-bold text-(--archive-text-default)"
          data-testid="card-detail-supply-type"
          ><span class="sr-only">{`${labels.type}: `}</span>{supplyType}</span
        >
      {/if}
    </div>
  </div>

  <h1 id={titleId} class={STAGE_TITLE_CLASS} data-i18n-keep>
    {card.title}
  </h1>

  {#if characterName || unit}
    <p
      class="flex flex-wrap items-center gap-x-2 text-sm font-semibold text-(--archive-text-strong)"
    >
      {#if characterName}
        <svelte:element
          this={characterHref ? "a" : "span"}
          href={characterHref ?? undefined}
          class={characterHref ? linkClass : "inline-flex min-h-11 items-center gap-2"}
        >
          <CharacterAvatar
            src={characterId !== null ? getLocalCharacterThumbnailAssetURL(characterId) : null}
            label={characterName ?? ""}
            {characterId}
            variant="xs"
            decorative
          />
          <span class="truncate">{characterName}</span>
        </svelte:element>
      {/if}
      {#if unit}
        {#if characterName}
          <span class="text-(--archive-text-muted)" aria-hidden="true">·</span>
        {/if}
        <svelte:element
          this={unitHref ? "a" : "span"}
          href={unitHref ?? undefined}
          class={`${unitHref ? linkClass : "inline-flex min-h-11 items-center gap-2"} font-medium text-(--archive-text-muted)`}
          data-testid="card-detail-unit"
        >
          <UnitIconBadge {unit} variant="sm" />
          <span class="truncate">
            {#await unitProfiles}
              {formatUnitFallbackLabel(unit)}
            {:then profiles}
              {profiles[unit] ?? formatUnitFallbackLabel(unit)}
            {:catch}
              {formatUnitFallbackLabel(unit)}
            {/await}
          </span>
        </svelte:element>
      {/if}
    </p>
  {/if}

  <ul class="flex flex-wrap items-center gap-2 text-sm">
    {#if attrName}
      <li class={chipClass}>
        {#if attrIconPath}
          <img
            src={getDynamicStaticAssetURL(attrIconPath)}
            alt=""
            aria-hidden="true"
            class="size-5 object-contain"
            decoding="async"
          />
        {/if}
        {attrName}
      </li>
    {/if}
    {#if rarityIconUrls.length > 0}
      <li class={chipClass} data-testid="card-detail-rarity">
        {#each rarityIconUrls as iconUrl, index (index)}
          <img
            src={iconUrl}
            alt=""
            aria-hidden="true"
            class="-mx-0.5 size-4 object-contain"
            decoding="async"
          />
        {/each}
        {#if rarityName}<span class="sr-only">{rarityName}</span>{/if}
      </li>
    {/if}
    {#if releaseAt !== null}
      <li class={`${chipClass} tabular-nums`} data-testid="card-detail-release">
        <span class="sr-only">{`${labels.release}: `}</span>{formatDisplayDateTime(
          releaseAt,
          uiLocale,
          dateTimeFormat
        )}
      </li>
    {/if}
  </ul>

  {#if hasTablist}
    <div
      class="tabs tabs-box content-card-inset mt-1 flex w-full max-w-80 gap-1 p-1 md:mt-auto"
      role="tablist"
      aria-label={labels.artVersion}
    >
      {#each availableTabs as tab, index (tab)}
        <button
          id={tabId(tab)}
          type="button"
          role="tab"
          aria-selected={resolvedTab === tab}
          aria-controls={panelId}
          tabindex={resolvedTab === tab ? 0 : -1}
          class={getTabClass(tab)}
          onclick={() => (activeTab = tab)}
          onkeydown={(event) => handleTabKeydown(event, index)}
        >
          {tab === "trained" ? labels.trained : labels.normal}
        </button>
      {/each}
    </div>
  {/if}
</DetailHeroStage>

{#if fullArtUrl}
  <ImagePreviewDialog
    bind:open={previewOpen}
    src={fullArtUrl}
    alt={artAlt}
    fallbackLabel={labels.imageUnavailable}
    closeLabel={labels.close}
    downloadLabel={labels.gallery.download}
    openInNewWindowLabel={labels.gallery.openInNewWindow}
    formatOptions={previewFormatOptions}
    dialogImageClass="h-auto max-h-[88vh] w-auto max-w-full object-contain rounded-lg"
  />
{/if}

<CardDetailGalleryDialog
  bind:open={galleryOpen}
  {card}
  title={labels.galleryTitle}
  loadingLabel={labels.galleryLoading}
  normalLabel={labels.normal}
  trainedLabel={labels.trained}
  labels={labels.gallery}
  assetLabels={labels.galleryAssets}
/>
