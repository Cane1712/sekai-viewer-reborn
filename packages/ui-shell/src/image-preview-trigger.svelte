<script lang="ts">
  import Icon from "@iconify/svelte";
  import { onDestroy, untrack } from "svelte";
  import type { Snippet } from "svelte";
  import {
    ImageRetryController,
    STATIC_ASSET_RETRY_POLICY,
    type ImageRetryPolicy
  } from "./image-retry/index";

  type Props = {
    src: string;
    fallbackSrc?: string;
    alt?: string;
    fallbackLabel?: string;
    ariaLabel?: string;
    buttonClass?: string;
    imageClass?: string;
    retryPolicy?: ImageRetryPolicy;
    disabled?: boolean;
    /** Bind to learn when the image has loaded or finally failed. */
    settled?: boolean;
    onclick?: () => void;
    children?: Snippet;
  };

  let {
    src,
    fallbackSrc,
    alt = "",
    fallbackLabel = "",
    ariaLabel = "",
    buttonClass = "block w-full cursor-zoom-in focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
    imageClass = "h-auto max-h-full w-full object-contain",
    retryPolicy = STATIC_ASSET_RETRY_POLICY,
    disabled = false,
    settled = $bindable(),
    onclick,
    children
  }: Props = $props();

  // Seed the controller for the initial render without making construction the
  // source of reactivity; the pre-effect keeps it synchronized thereafter.
  const imageRetry = untrack(() => new ImageRetryController(src, fallbackSrc, retryPolicy));

  $effect.pre(() => {
    imageRetry.setSources(src, fallbackSrc, retryPolicy);
  });

  $effect(() => {
    settled = imageRetry.imageLoaded;
  });

  onDestroy(() => imageRetry.dispose());
</script>

<button
  type="button"
  class={`${buttonClass} ${disabled || imageRetry.imageFailed ? "cursor-default" : ""}`}
  {onclick}
  aria-label={(imageRetry.imageFailed && fallbackLabel ? fallbackLabel : ariaLabel || alt) ||
    undefined}
  disabled={disabled || imageRetry.imageFailed}
>
  {#if children}
    {@render children()}
  {:else if !imageRetry.imageFailed}
    <div class="group relative size-full overflow-hidden">
      {#if !imageRetry.imageLoaded}
        <div
          class="image-preview-loading skeleton absolute inset-0 rounded-[inherit]"
          aria-hidden="true"
        ></div>
      {/if}
      {#key imageRetry.requestKey}
        {@const requestSnapshot = imageRetry.requestSnapshot}
        <img
          src={imageRetry.requestUrl}
          {alt}
          class={`${imageClass} transition-[opacity,transform] duration-280 ease-out motion-reduce:transition-none in-data-low-motion:transition-none ${imageRetry.imageLoaded ? "scale-100 opacity-100" : "scale-[1.02] opacity-0 motion-reduce:scale-100 in-data-low-motion:scale-100"}`}
          onload={() => requestSnapshot && imageRetry.handleImageLoad(requestSnapshot)}
          onerror={() => requestSnapshot && imageRetry.handleImageError(requestSnapshot)}
          {@attach (image) => {
            if (requestSnapshot) imageRetry.syncCompleteImage(image, requestSnapshot);
          }}
        />
      {/key}
      {#if imageRetry.imageLoaded}
        <!-- magnifying glass overlay — bottom-right -->
        <span
          class="image-preview-magnifier pointer-events-none absolute right-3 bottom-3 flex size-10 items-center justify-center rounded-full bg-base-100/60 text-base-content/70 backdrop-blur-sm transition-opacity duration-180 group-hover:opacity-100 motion-reduce:transition-none in-data-low-motion:transition-none group-focus-visible:opacity-100 sm:opacity-0"
          aria-hidden="true"
        >
          <Icon icon="mdi:magnify-plus-outline" class="size-5" />
        </span>
      {/if}
    </div>
  {:else}
    <div
      class="flex size-full min-h-0 flex-col items-center justify-center gap-3 px-6 text-center text-sm text-base-content/65"
    >
      <Icon icon="mdi:file-remove-outline" class="size-10 opacity-75" aria-hidden="true" />
      {#if fallbackLabel}
        <span class="font-medium">{fallbackLabel}</span>
      {/if}
    </div>
  {/if}
</button>
