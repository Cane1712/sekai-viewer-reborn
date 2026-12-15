<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy } from "svelte";
  import { getCardAttrIconUrl } from "./card-attr-icons";
  import { CARD_THUMBNAIL_ATTR_ICON, CARD_THUMBNAIL_STAR } from "@platform/image-composer";
  import { CARD_ICON_SHADOW_CLASS } from "./card-thumbnail-data";
  import rarityBirthdayUrl from "@platform/image-composer/assets/card-icons/rarity_birthday.png";
  import rarityStarAfterTrainingUrl from "@platform/image-composer/assets/card-icons/rarity_star_afterTraining.png";
  import rarityStarNormalUrl from "@platform/image-composer/assets/card-icons/rarity_star_normal.png";
  import frame1Url from "@platform/image-composer/assets/card-frames/cardFrame_S_1.png";
  import frame2Url from "@platform/image-composer/assets/card-frames/cardFrame_S_2.png";
  import frame3Url from "@platform/image-composer/assets/card-frames/cardFrame_S_3.png";
  import frame4Url from "@platform/image-composer/assets/card-frames/cardFrame_S_4.png";
  import frameBirthdayUrl from "@platform/image-composer/assets/card-frames/cardFrame_S_bd.png";
  import {
    ImageRetryController,
    STATIC_ASSET_RETRY_POLICY,
    type ImageRetryPolicy
  } from "./image-retry";

  let {
    src,
    alt,
    fallbackLabel = "",
    fallbackSrc = null,
    trained = false,
    attr = null,
    rarityType = null,
    rarityCount = 0,
    loadMode = "visible",
    showFrame = true,
    showIcons = true,
    maxSize = 160,
    containerClass = "relative overflow-hidden rounded-lg bg-base-200 aspect-square",
    imageClass = "size-full object-cover",
    retryPolicy = STATIC_ASSET_RETRY_POLICY,
    composedSrc = null
  }: {
    src: string | null;
    alt: string;
    fallbackLabel?: string;
    fallbackSrc?: string | null;
    trained?: boolean;
    attr?: string | null;
    rarityType?: string | null;
    rarityCount?: number;
    loadMode?: "immediate" | "visible";
    showFrame?: boolean;
    showIcons?: boolean;
    maxSize?: number | null;
    containerClass?: string;
    imageClass?: string;
    retryPolicy?: ImageRetryPolicy;
    /**
     * URL of the finished picture (art, frame, attribute and stars in one image), drawn as the
     * one image instead of the layers when both `showFrame` and `showIcons` are on. If it fails
     * after its retries, the layered thumbnail is drawn instead.
     */
    composedSrc?: string | null;
  } = $props();

  let imageVisible = $state(false);
  let observedNode: HTMLDivElement | null = $state(null);
  let previousSourceKey: string | null = null;
  let previousLoadMode: "immediate" | "visible" | null = null;
  // The composed URL that finally failed; the layers are drawn for it from then on.
  let failedComposedSrc: string | null = $state(null);

  const composedActive = $derived(
    !!composedSrc && showFrame && showIcons && failedComposedSrc !== composedSrc
  );
  const getRetrySources = (): [string, string | undefined, ImageRetryPolicy] =>
    composedActive
      ? [composedSrc ?? "", undefined, retryPolicy]
      : [src ?? "", fallbackSrc ?? undefined, retryPolicy];
  const imageRetry = new ImageRetryController(...getRetrySources());
  const currentSrc = $derived(imageRetry.currentSrc);
  const shouldRenderImage = $derived(loadMode === "immediate" || imageVisible);
  const resolvedRarityCount = $derived(
    rarityCount > 0 ? rarityCount : rarityType === "rarity_birthday" ? 1 : 0
  );

  $effect.pre(() => {
    // A composed picture that finally failed falls back to the layers before anything paints.
    if (composedActive && imageRetry.imageFailed) {
      failedComposedSrc = composedSrc;
    }
  });

  $effect.pre(() => {
    const sourceKey = `${src ?? ""}\0${fallbackSrc ?? ""}\0${composedSrc ?? ""}`;
    const sourceChanged = previousSourceKey !== null && previousSourceKey !== sourceKey;
    const loadModeChanged = previousLoadMode !== null && previousLoadMode !== loadMode;

    if (sourceChanged || loadModeChanged) {
      imageVisible = loadMode === "immediate";
    }
    if (loadModeChanged && !sourceChanged) {
      imageRetry.reset();
    }

    previousSourceKey = sourceKey;
    previousLoadMode = loadMode;
    imageRetry.setSources(...getRetrySources());
  });

  onDestroy(() => imageRetry.dispose());

  $effect(() => {
    if (loadMode !== "visible" || imageVisible || !observedNode) {
      return;
    }

    if (typeof IntersectionObserver === "undefined") {
      imageVisible = true;
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          imageVisible = true;
          observer.disconnect();
        }
      },
      { threshold: 0.01 }
    );

    observer.observe(observedNode);

    return () => {
      observer.disconnect();
    };
  });

  const frameUrlByLevel: Record<string, string> = {
    "1": frame1Url,
    "2": frame2Url,
    "3": frame3Url,
    "4": frame4Url,
    bd: frameBirthdayUrl
  };

  const getRarityIconUrl = (): string | null => {
    if (rarityType === "rarity_birthday") {
      return rarityBirthdayUrl;
    }

    if (resolvedRarityCount <= 0) {
      return null;
    }

    return trained ? rarityStarAfterTrainingUrl : rarityStarNormalUrl;
  };

  const getFrameUrl = (): string | null => {
    if (!showFrame) {
      return null;
    }

    const frameLevel = rarityType === "rarity_birthday" ? "bd" : String(resolvedRarityCount);
    return frameUrlByLevel[frameLevel] ?? null;
  };
</script>

<div
  class={`relative ${containerClass}`}
  style={maxSize != null ? `max-width:${maxSize}px` : undefined}
  bind:this={observedNode}
>
  {#if !shouldRenderImage || (!imageRetry.imageLoaded && !imageRetry.imageFailed && src)}
    <div
      class={["skeleton absolute inset-0 rounded-[inherit]", !shouldRenderImage && "animate-none"]}
      aria-hidden="true"
    ></div>
  {/if}

  {#if !currentSrc || imageRetry.imageFailed}
    <div
      class="flex size-full min-h-0 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-base-content/65"
    >
      <Icon icon="mdi:file-remove-outline" class="size-10 opacity-75" aria-hidden="true" />
      {#if fallbackLabel}
        <span class="font-medium">{fallbackLabel}</span>
      {/if}
    </div>
  {/if}

  {#if shouldRenderImage && currentSrc}
    {#key imageRetry.requestKey}
      {@const requestSnapshot = imageRetry.requestSnapshot}
      <img
        src={imageRetry.requestUrl}
        {alt}
        loading={loadMode === "visible" ? "lazy" : "eager"}
        decoding="async"
        class={`${imageClass} transition-[opacity,transform] duration-280 ease-out motion-reduce:transition-none in-data-low-motion:transition-none ${imageRetry.imageLoaded && !imageRetry.imageFailed ? "scale-100 opacity-100" : "scale-[1.02] opacity-0 motion-reduce:scale-100 in-data-low-motion:scale-100"} ${imageRetry.imageFailed ? "pointer-events-none sr-only" : ""}`}
        onload={() => requestSnapshot && imageRetry.handleImageLoad(requestSnapshot)}
        onerror={() => requestSnapshot && imageRetry.handleImageError(requestSnapshot)}
        {@attach (image) => {
          if (requestSnapshot) imageRetry.syncCompleteImage(image, requestSnapshot);
        }}
      />
    {/key}
  {/if}

  <!-- The frame, stars, and attribute are drawn at once; the art fades in under them. A composed
       picture already contains them. -->
  {#if showFrame && !composedActive}
    {@const frameUrl = getFrameUrl()}
    {#if frameUrl}
      <img
        src={frameUrl}
        alt=""
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 z-10 size-full object-fill"
        decoding="async"
      />
    {/if}
  {/if}

  {#if showIcons && !composedActive}
    {@const attrIconUrl = getCardAttrIconUrl(attr)}
    {@const rarityIconUrl = getRarityIconUrl()}
    <svg
      class="pointer-events-none absolute inset-0 z-20 size-full"
      viewBox="0 0 100 100"
      aria-hidden="true"
    >
      <!-- The composed picture draws the same geometry (`@platform/image-composer`). -->
      {#if attrIconUrl}
        <image
          x={CARD_THUMBNAIL_ATTR_ICON.x}
          y={CARD_THUMBNAIL_ATTR_ICON.y}
          width={CARD_THUMBNAIL_ATTR_ICON.size}
          height={CARD_THUMBNAIL_ATTR_ICON.size}
          class={CARD_ICON_SHADOW_CLASS}
          href={attrIconUrl}
        />
      {/if}
      {#if rarityIconUrl && resolvedRarityCount > 0}
        {#each Array.from(Array(resolvedRarityCount).keys()) as index (`card-thumbnail-rarity-${trained}-${index}`)}
          <image
            y={CARD_THUMBNAIL_STAR.y}
            width={CARD_THUMBNAIL_STAR.size}
            height={CARD_THUMBNAIL_STAR.size}
            class={CARD_ICON_SHADOW_CLASS}
            href={rarityIconUrl}
            x={CARD_THUMBNAIL_STAR.x + index * CARD_THUMBNAIL_STAR.step}
          />
        {/each}
      {/if}
    </svg>
  {/if}
</div>
