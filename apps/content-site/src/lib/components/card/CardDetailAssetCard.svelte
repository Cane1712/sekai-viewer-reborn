<script lang="ts">
  import { getCardFullAssetURL } from "#lib/assets/index.js";
  import type { CardDetail } from "#lib/domain/card-detail.js";
  import CardDetailGalleryDialog from "#lib/components/card/CardDetailGalleryDialog.svelte";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { CardFrameOverlay, ImagePreviewDialog } from "@platform/ui-shell";
  import Icon from "@iconify/svelte";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";

  export type CardAssetTab = "normal" | "trained";

  let {
    card,
    region,
    activeTab = $bindable<CardAssetTab>("normal"),
    normalLabel,
    trainedLabel,
    imageUnavailableLabel,
    cardImageAltSuffix,
    closeLabel,
    galleryButtonLabel,
    galleryTitle,
    galleryDescription,
    galleryLoadingLabel,
    galleryUnavailableLabel,
    galleryThumbnailLabel,
    gallerySmallLabel,
    galleryFullLabel,
    galleryCutoutLabel,
    galleryCutoutTrimmedLabel,
    galleryGachaLabel
  }: {
    card: CardDetail;
    region: SupportedRegion;
    activeTab?: CardAssetTab;
    normalLabel: string;
    trainedLabel: string;
    imageUnavailableLabel: string;
    cardImageAltSuffix: string;
    closeLabel: string;
    galleryButtonLabel: string;
    galleryTitle: string;
    galleryDescription: string;
    galleryLoadingLabel: string;
    galleryUnavailableLabel: string;
    galleryThumbnailLabel: string;
    gallerySmallLabel: string;
    galleryFullLabel: string;
    galleryCutoutLabel: string;
    galleryCutoutTrimmedLabel: string;
    galleryGachaLabel: string;
  } = $props();

  let previewOpen = $state(false);
  // The frame, stars, and attribute wait for the art, so they never float on an empty box.
  let artSettled = $state(false);
  let galleryOpen = $state(false);
  const previewFormatOptions = ["webp", "png"];
  const normalizedPreviewFormatOptions = previewFormatOptions
    .map((format) => format.trim().toLowerCase())
    .filter(Boolean);

  const isTrainableCard = (): boolean =>
    card.rarityType === "rarity_3" || card.rarityType === "rarity_4";
  const isTrainedOnlyCard = (): boolean =>
    card.initialSpecialTrainingStatus === "done" && isTrainableCard();
  const availableTabs = $derived.by<CardAssetTab[]>(() => {
    const tabs: CardAssetTab[] = [];
    if (!isTrainedOnlyCard()) {
      tabs.push("normal");
    }
    if (isTrainableCard()) {
      tabs.push("trained");
    }
    return tabs.length > 0 ? tabs : (["normal"] as CardAssetTab[]);
  });
  const resolvedTab = $derived(availableTabs.includes(activeTab) ? activeTab : availableTabs[0]);
  const isTrainedTab = (tab: CardAssetTab): boolean => tab === "trained";
  const getTabLabel = (tab: CardAssetTab): string =>
    tab === "trained" ? trainedLabel : normalLabel;
  const getTabClass = (tab: CardAssetTab): string =>
    `tab min-h-11 min-w-0 flex-1 whitespace-nowrap rounded-xl border border-transparent px-2 text-xs font-semibold transition-colors sm:text-sm ${
      resolvedTab === tab
        ? "tab-active border-primary/45 bg-primary text-primary-content shadow-sm"
        : "text-base-content/70 hover:bg-base-100/80"
    }`;
  const uid = $props.id();
  const tabId = (tab: CardAssetTab): string => `${uid}-tab-${tab}`;
  const panelId = `${uid}-panel`;
  const hasTablist = $derived(availableTabs.length > 1);
  const handleTabKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, availableTabs.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = availableTabs[nextIndex]!;
    activeTab = nextTab;
    document.getElementById(tabId(nextTab))?.focus();
  };
  const getAssetUrl = (
    tab: CardAssetTab,
    assetRegion: SupportedRegion = "jp",
    extension = "webp"
  ): string | null => {
    if (!card.assetBundleName) {
      return null;
    }
    return getCardFullAssetURL(card.assetBundleName, isTrainedTab(tab), assetRegion, extension);
  };
  const imageUrl = $derived(getAssetUrl(resolvedTab));
  const openPreview = (): void => {
    previewOpen = true;
  };

  $effect(() => {
    if (card.id || region || activeTab) {
      previewOpen = false;
      galleryOpen = false;
    }
  });
</script>

<!-- Embedded in the hero: the art always carries the in-game frame, stars, and attribute. -->
<div class="flex w-full flex-col gap-3">
  {#if hasTablist}
    <div class="tabs tabs-box content-card-inset flex w-full gap-1 p-1" role="tablist">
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
          {getTabLabel(tab)}
        </button>
      {/each}
    </div>
  {/if}

  <div
    id={hasTablist ? panelId : undefined}
    role={hasTablist ? "tabpanel" : undefined}
    aria-labelledby={hasTablist ? tabId(resolvedTab) : undefined}
    class="relative isolate aspect-video w-full overflow-hidden rounded-xl bg-(--archive-surface-sunken) has-focus-visible:ring-2 has-focus-visible:ring-(--archive-focus-ring) has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-(--archive-focus-offset)"
    data-testid="card-detail-art"
  >
    {#if imageUrl}
      <!-- Opens the raw illustration; the frame sits above it and lets clicks through. -->
      <AssetImage
        src={imageUrl}
        alt={`${card.title} ${cardImageAltSuffix}`}
        fallbackLabel={imageUnavailableLabel}
        buttonClass="block size-full cursor-zoom-in focus-visible:outline-none"
        interactive={true}
        imageClass="size-full object-cover"
        onclick={openPreview}
        bind:settled={artSettled}
      />
      <ImagePreviewDialog
        bind:open={previewOpen}
        src={imageUrl}
        alt={`${card.title} ${cardImageAltSuffix}`}
        fallbackLabel={imageUnavailableLabel}
        {closeLabel}
        formatOptions={normalizedPreviewFormatOptions}
        dialogImageClass="h-auto max-h-[88vh] w-auto max-w-full object-contain rounded-2xl"
      />
    {:else}
      <div
        class="flex size-full flex-col items-center justify-center gap-3 px-6 text-center text-sm text-(--archive-text-muted)"
      >
        <Icon icon="mdi:file-remove-outline" class="size-10 opacity-75" aria-hidden="true" />
        <span class="font-medium">{imageUnavailableLabel}</span>
      </div>
    {/if}
    {#if !imageUrl || artSettled}
      <CardFrameOverlay {card} trained={isTrainedTab(resolvedTab)} />
    {/if}
  </div>

  <div class="flex w-full justify-end">
    <button
      type="button"
      class="btn btn-ghost btn-sm min-h-11 gap-1.5 px-3 text-xs font-semibold"
      disabled={!card.assetBundleName}
      onclick={() => (galleryOpen = true)}
    >
      <Icon icon="mdi:view-grid-outline" class="size-4" aria-hidden="true" />
      {galleryButtonLabel}
    </button>
  </div>
</div>

<CardDetailGalleryDialog
  bind:open={galleryOpen}
  {card}
  title={galleryTitle}
  description={galleryDescription}
  {closeLabel}
  {normalLabel}
  {trainedLabel}
  loadingLabel={galleryLoadingLabel}
  unavailableLabel={galleryUnavailableLabel}
  thumbnailLabel={galleryThumbnailLabel}
  smallLabel={gallerySmallLabel}
  fullLabel={galleryFullLabel}
  cutoutLabel={galleryCutoutLabel}
  cutoutTrimmedLabel={galleryCutoutTrimmedLabel}
  gachaLabel={galleryGachaLabel}
/>
