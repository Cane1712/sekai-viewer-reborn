<script lang="ts">
  import { PlaceholderImage } from "@platform/ui-shell";
  import Icon from "@iconify/svelte";

  /**
   * Decorative 28px avatar inside a labelled character chip; no image, or one
   * that fails to load, shows an icon instead.
   */
  let { src }: { src: string | null } = $props();

  let failedSrc = $state<string | null>(null);
</script>

<span
  class="relative flex size-7 shrink-0 items-center justify-center overflow-hidden rounded-full border border-(--archive-border-subtle) bg-(--archive-surface-sunken)"
  aria-hidden="true"
>
  {#if src && src !== failedSrc}
    <PlaceholderImage
      placeholder="parent"
      {src}
      alt=""
      class="size-full object-cover object-top"
      onerror={() => (failedSrc = src)}
    />
  {:else}
    <Icon icon="mdi:account" class="size-4" />
  {/if}
</span>
