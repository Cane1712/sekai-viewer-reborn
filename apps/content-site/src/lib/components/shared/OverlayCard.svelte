<script lang="ts" module>
  export type OverlayCardChipTone = "current" | "upcoming" | "ended";
  export type OverlayCardChip = { label: string; tone: OverlayCardChipTone };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import EventCardFrame from "#lib/components/shared/EventCardFrame.svelte";
  import { EVENT_LIST_CARD_FRAME_CLASS } from "#lib/styles/event-card.js";

  /**
   * Catalogue "overlay card": the artwork fills the card at its own aspect ratio, a status
   * chip sits at the top start, and a dark neutral bottom scrim carries the title and meta lines.
   */
  let {
    href,
    imageSrc,
    imageFallbackSrc,
    imageAlt = "",
    mediaClass = "aspect-488/208",
    chip = null,
    title,
    metaLines = [],
    concealed = false,
    cornerEnd,
    overlay,
    onclick
  }: {
    href: string;
    /** Null when the item has no artwork; the title still renders on the plain surface. */
    imageSrc: string | null;
    imageFallbackSrc?: string;
    /** Usually empty: the title inside the same link already names the item. */
    imageAlt?: string;
    /** Aspect-ratio utility for the artwork, which also sets the card height. */
    mediaClass?: string;
    chip?: OverlayCardChip | null;
    title: string;
    metaLines?: string[];
    /** Hides artwork, chip, and text, e.g. behind a spoiler overlay. */
    concealed?: boolean;
    /** Optional content at the top inline-end corner, mirroring the chip (e.g. a unit icon). */
    cornerEnd?: Snippet;
    overlay?: Snippet;
    onclick?: (event: MouseEvent) => void;
  } = $props();

  // Solid chips: the label must stay readable over any artwork.
  const CHIP_TONE_CLASS: Record<OverlayCardChipTone, string> = {
    current: "badge-success",
    upcoming: "badge-info",
    ended:
      "border-(--archive-border-subtle) bg-(--archive-surface-overlay) text-(--archive-text-default)"
  };
</script>

<EventCardFrame {href} frameClass={EVENT_LIST_CARD_FRAME_CLASS} useBody={false} {overlay} {onclick}>
  <div class={`relative overflow-hidden bg-(--archive-surface-sunken) ${mediaClass}`}>
    {#if !concealed}
      {#if imageSrc}
        <AssetImage
          src={imageSrc}
          fallbackSrc={imageFallbackSrc}
          alt={imageAlt}
          loadMode="visible"
          imageClass="size-full object-cover"
          buttonClass="block size-full"
        />
      {/if}
      <!-- A dark neutral scrim in every theme: the light text keeps its contrast over any artwork. -->
      <div
        class="pointer-events-none absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-neutral/95 from-25% via-neutral/70 via-65% to-transparent"
        aria-hidden="true"
      ></div>
      {#if chip}
        <span
          class={`badge badge-sm absolute inset-s-2.5 top-2.5 z-10 gap-1.5 font-bold shadow-sm ${CHIP_TONE_CLASS[chip.tone]}`}
          ><span class="size-1.5 rounded-full bg-current" aria-hidden="true"
          ></span>{chip.label}</span
        >
      {/if}
      {#if cornerEnd}
        <div class="absolute inset-e-2.5 top-2.5 z-10">{@render cornerEnd()}</div>
      {/if}
      <div class="absolute inset-x-0 bottom-0 z-10 flex flex-col gap-0.5 px-3.5 pt-6 pb-2.5">
        <h2 class="truncate text-base/snug font-bold text-neutral-content">{title}</h2>
        {#each metaLines as line, index (index)}
          <p class="truncate text-xs text-neutral-content/80 tabular-nums">{line}</p>
        {/each}
      </div>
    {/if}
  </div>
</EventCardFrame>
