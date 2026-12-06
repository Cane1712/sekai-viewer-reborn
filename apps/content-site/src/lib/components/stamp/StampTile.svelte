<script lang="ts">
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import { getStampDisplayName, type StampItem } from "#lib/domain/stamp.js";

  let {
    stamp,
    imageSrc,
    imageUnavailableLabel,
    onOpen
  }: {
    stamp: StampItem;
    imageSrc: string | null;
    imageUnavailableLabel: string;
    /** Opens the stamp's preview, which carries its name, characters, and how to obtain it. */
    onOpen: (trigger: HTMLButtonElement) => void;
  } = $props();

  const displayName = $derived(getStampDisplayName(stamp.name));
</script>

<!-- The image above the stamp's own text. The label repeats that text, so an image fallback
     message never joins the name; the title shows the whole text when the line truncates. -->
<button
  type="button"
  class="content-card-shell group flex size-full min-w-0 cursor-zoom-in flex-col gap-2 rounded-2xl p-2 text-center outline-none transition-[transform,border-color,background-color] duration-180 hover-lift hover:border-primary/35 hover:bg-(--archive-surface-raised) focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 motion-reduce:transition-none"
  aria-haspopup="dialog"
  data-stamp-preview-id={stamp.id}
  aria-label={displayName}
  title={displayName}
  onclick={(event) => onOpen(event.currentTarget)}
>
  <span
    class="relative block aspect-square w-full overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
  >
    {#if imageSrc}
      <AssetImage
        buttonClass="block size-full overflow-hidden"
        src={imageSrc}
        alt=""
        fallbackLabel={imageUnavailableLabel}
        loadMode="visible"
        imageClass="size-full object-contain"
      />
    {:else}
      <span
        class="flex size-full items-center justify-center p-2 text-center text-xs text-(--archive-text-muted)"
        >{imageUnavailableLabel}</span
      >
    {/if}
  </span>
  <span class="block w-full truncate text-xs text-(--archive-text-muted)">{displayName}</span>
</button>
