<script lang="ts">
  import {
    ImageViewer,
    type ClassicViewerImage,
    type ClassicViewerLabels
  } from "@platform/ui-classic";

  type Props = {
    src: string;
    alt: string;
    downloadHref?: string;
    /** The whole set the viewer pages through; defaults to this image alone. */
    images?: readonly ClassicViewerImage[];
    index?: number;
    viewerLabels: ClassicViewerLabels;
    /** Classes for the <img> (size, object fit). */
    class?: string;
    loading?: "lazy" | "eager";
  };

  let {
    src,
    alt,
    downloadHref,
    images,
    index = 0,
    viewerLabels,
    class: className = "",
    loading = "lazy"
  }: Props = $props();

  let open = $state(false);
  let current = $state(0);
  const set = $derived(images ?? [{ src, alt, downloadHref: downloadHref ?? src }]);
</script>

<button
  type="button"
  class="block cursor-zoom-in border-0 bg-transparent p-0"
  aria-label={alt}
  aria-haspopup="dialog"
  onclick={() => {
    current = images ? index : 0;
    open = true;
  }}
>
  <img {src} alt="" class={className} {loading} decoding="async" />
</button>
<ImageViewer bind:open bind:index={current} images={set} labels={viewerLabels} />
