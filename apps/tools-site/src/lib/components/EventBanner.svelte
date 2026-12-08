<script lang="ts">
  import { PlaceholderImage } from "@platform/ui-shell";
  import Icon from "@iconify/svelte";

  /**
   * A decorative event banner that fills its frame. A missing or failed image (regional asset
   * hosts do not carry every banner) leaves a quiet placeholder icon instead of a broken image.
   */
  let { src }: { src: string | null } = $props();
  let failedSrc = $state<string | null>(null);
  const showImage = $derived(src !== null && src !== failedSrc);
</script>

{#if showImage}
  <PlaceholderImage
    placeholder="parent"
    {src}
    alt=""
    class="block size-full object-cover"
    decoding="async"
    onerror={() => (failedSrc = src)}
  />
{:else}
  <span
    class="event-banner-placeholder grid size-full place-items-center text-(--archive-text-muted)"
    aria-hidden="true"
  >
    <Icon icon="mdi:calendar-star" class="size-7 opacity-60" />
  </span>
{/if}
