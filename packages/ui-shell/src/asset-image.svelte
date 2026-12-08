<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy } from "svelte";
  import ImagePreviewTrigger from "./image-preview-trigger.svelte";
  import {
    ImageRetryController,
    STATIC_ASSET_RETRY_POLICY,
    type ImageRetryPolicy
  } from "./image-retry/index";

  let {
    src,
    fallbackSrc,
    alt = "",
    fallbackLabel = "",
    imageClass = "h-full w-full object-contain",
    buttonClass = "block w-full overflow-hidden",
    loadMode = "immediate",
    interactive = false,
    retryPolicy = STATIC_ASSET_RETRY_POLICY,
    showFailure = true,
    settled = $bindable(),
    onclick
  }: {
    src: string;
    fallbackSrc?: string;
    alt?: string;
    fallbackLabel?: string;
    imageClass?: string;
    buttonClass?: string;
    loadMode?: "immediate" | "visible";
    interactive?: boolean;
    retryPolicy?: ImageRetryPolicy;
    /** When false, a failed image leaves the frame empty instead of showing the failure icon. */
    showFailure?: boolean;
    /** Bind to learn when the image has loaded or finally failed, e.g. to draw a frame over it. */
    settled?: boolean;
    onclick?: () => void;
  } = $props();

  let imageVisible = $state(false);
  let observedNode = $state<HTMLDivElement | null>(null);
  let previousSourceKey: string | null = null;
  // Props are applied by the effect below rather than captured as constructor state.
  const imageRetry = new ImageRetryController("", undefined, STATIC_ASSET_RETRY_POLICY);
  const shouldRenderImage = $derived(loadMode === "immediate" || imageVisible);
  let previewSettled = $state(false);

  $effect(() => {
    settled = shouldRenderImage && (interactive ? previewSettled : imageRetry.imageLoaded);
  });

  $effect.pre(() => {
    const sourceKey = `${src}\0${fallbackSrc ?? ""}\0${loadMode}`;
    if (previousSourceKey !== null && previousSourceKey !== sourceKey) {
      imageVisible = loadMode === "immediate";
    }
    previousSourceKey = sourceKey;
    imageRetry.setSources(src, fallbackSrc, retryPolicy);
  });
  onDestroy(() => imageRetry.dispose());
  $effect(() => {
    if (loadMode !== "visible" || imageVisible || !observedNode) return;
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
    return () => observer.disconnect();
  });
</script>

{#if interactive}
  {#if shouldRenderImage}
    <ImagePreviewTrigger
      {src}
      {fallbackSrc}
      {alt}
      {fallbackLabel}
      ariaLabel={alt || fallbackLabel}
      {buttonClass}
      {imageClass}
      {retryPolicy}
      {onclick}
      bind:settled={previewSettled}
    />
  {:else}
    <div class={buttonClass} bind:this={observedNode}>
      <div class="relative size-full overflow-hidden">
        <!-- Still until the image is in view and loading. -->
        <div
          class="skeleton absolute inset-0 rounded-[inherit] animate-none"
          aria-hidden="true"
        ></div>
      </div>
    </div>
  {/if}
{:else}
  <div class={buttonClass}>
    <div class="relative size-full overflow-hidden" bind:this={observedNode}>
      {#if !shouldRenderImage || (!imageRetry.imageLoaded && !imageRetry.imageFailed)}
        <div
          class={[
            "skeleton absolute inset-0 rounded-[inherit]",
            !shouldRenderImage && "animate-none"
          ]}
          aria-hidden="true"
        ></div>
      {/if}
      {#if imageRetry.imageFailed && showFailure}
        <div
          class="flex size-full min-h-0 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-base-content/65"
        >
          <Icon
            icon="mdi:file-remove-outline"
            class="size-10 opacity-75"
            aria-hidden="true"
          />{#if fallbackLabel}<span class="font-medium">{fallbackLabel}</span>{/if}
        </div>
      {/if}
      {#if shouldRenderImage}
        {#key imageRetry.requestKey}
          {@const requestSnapshot = imageRetry.requestSnapshot}
          <img
            src={imageRetry.requestUrl}
            {alt}
            loading="eager"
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
    </div>
  </div>
{/if}
