<script lang="ts">
  import Icon from "@iconify/svelte";
  import AssetImage from "@platform/ui-shell/asset-image";
  import { placeholderClass, tileClass } from "./picker-styles";

  /**
   * One episode link of the event and unit pickers: thumbnail, an optional
   * eyebrow (episode label), the title, and an arrow.
   */
  let {
    href,
    onclick,
    imageUrl,
    eyebrow,
    title
  }: {
    href: string;
    onclick: (event: MouseEvent) => void;
    imageUrl: string | null;
    eyebrow?: string;
    title: string;
  } = $props();
</script>

<a
  class={`group grid min-h-16 grid-cols-[6rem_minmax(0,1fr)_auto] items-center gap-3.5 rounded-2xl p-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] ${tileClass}`}
  {href}
  {onclick}
>
  {#if imageUrl}
    <!-- AssetImage keeps a neutral placeholder when the asset is missing. -->
    <AssetImage
      src={imageUrl}
      alt=""
      loadMode="visible"
      buttonClass="block aspect-280/144 w-full overflow-hidden rounded-lg bg-(--archive-surface-sunken) text-(--archive-text-muted)"
      imageClass="size-full object-cover"
    />
  {:else}
    <span class={`aspect-280/144 w-full rounded-lg ${placeholderClass}`}>
      <Icon icon="mdi:image-outline" class="size-6" aria-hidden="true" />
    </span>
  {/if}
  <span class="min-w-0">
    {#if eyebrow}
      <span class="block text-xs font-bold tracking-wide text-primary">{eyebrow}</span>
    {/if}
    <span class="block truncate text-sm font-semibold text-(--archive-text-strong)" data-i18n-keep
      >{title}</span
    >
  </span>
  <Icon
    icon="mdi:arrow-right"
    class="me-2 size-5 shrink-0 text-(--archive-text-muted) group-hover:text-primary rtl:-scale-x-100"
    aria-hidden="true"
  />
</a>
