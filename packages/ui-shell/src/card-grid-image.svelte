<script lang="ts">
  import { onDestroy } from "svelte";
  import {
    ImageRetryController,
    STATIC_ASSET_RETRY_POLICY,
    type ImageRetryPolicy
  } from "./image-retry";

  let {
    src,
    fallbackSrc = null,
    alt,
    class: className = "",
    loading = "lazy",
    decoding = "async",
    retryPolicy = STATIC_ASSET_RETRY_POLICY,
    settled = $bindable()
  }: {
    src: string;
    fallbackSrc?: string | null;
    alt: string;
    class?: string;
    loading?: "eager" | "lazy";
    decoding?: "async" | "auto" | "sync";
    retryPolicy?: ImageRetryPolicy;
    /** Bind to learn when the art has loaded or finally failed. */
    settled?: boolean;
  } = $props();

  const getInitialRetrySources = (): [string, string | undefined, ImageRetryPolicy] => [
    src,
    fallbackSrc ?? undefined,
    retryPolicy
  ];
  const imageRetry = new ImageRetryController(...getInitialRetrySources());

  $effect.pre(() => {
    imageRetry.setSources(src, fallbackSrc ?? undefined, retryPolicy);
  });

  $effect(() => {
    settled = imageRetry.imageLoaded;
  });

  onDestroy(() => imageRetry.dispose());
</script>

{#key imageRetry.requestKey}
  {@const requestSnapshot = imageRetry.requestSnapshot}
  <img
    src={imageRetry.requestUrl}
    {alt}
    class={[
      className,
      "transition-opacity duration-280 ease-out motion-reduce:transition-none in-data-low-motion:transition-none",
      !imageRetry.imageLoaded && "opacity-0"
    ]}
    {loading}
    {decoding}
    onload={() => requestSnapshot && imageRetry.handleImageLoad(requestSnapshot)}
    onerror={() => requestSnapshot && imageRetry.handleImageError(requestSnapshot)}
    {@attach (image) => {
      if (requestSnapshot) imageRetry.syncCompleteImage(image, requestSnapshot);
    }}
  />
{/key}
