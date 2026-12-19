<script lang="ts">
  // A card's, event's or gacha's images as a grid of tiles; a tile opens the image viewer. An
  // image that fails to load (many are missing for some items) drops its tile.
  import type { GalleryImage } from "@platform/sekai-domain";
  import Section from "#lib/components/content/Section.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { openGallery } from "#lib/layers/controller.js";
  import type { GalleryViewItem } from "#lib/layers/gallery-state.js";
  import { galleryLabel } from "./gallery-view.js";

  let {
    title,
    images
  }: {
    /** The item's name, shown over the viewer. */
    title: string;
    images: readonly GalleryImage[];
  } = $props();
  const text = useText();

  // Which source each tile is on; past its last source, the image is missing.
  let attempts = $state<Record<string, number>>({});
  $effect(() => {
    void images;
    attempts = {};
  });
  const shown = $derived(
    images.filter((image) => (attempts[image.key] ?? 0) < image.sources.length)
  );
  // The training state is worth a word only when the gallery has both.
  const withState = $derived(new Set(images.map((image) => image.trained)).size > 1);
  const label = (image: GalleryImage): string => galleryLabel(text(), image, withState);

  const open = (image: GalleryImage): void => {
    const items = shown.map((entry): GalleryViewItem => ({
      key: entry.key,
      label: label(entry),
      sources: entry.sources.slice(attempts[entry.key] ?? 0)
    }));
    openGallery({
      title,
      items,
      index: Math.max(
        0,
        shown.findIndex((entry) => entry.key === image.key)
      )
    });
  };
</script>

{#if shown.length > 0}
  <Section title={text().t("gallery.title")}>
    <ul class="grid grid-cols-2 gap-2 sm:grid-cols-3">
      {#each shown as image (image.key)}
        <li class="min-w-0">
          <button
            type="button"
            class="press group flex w-full flex-col gap-1 text-left"
            onclick={() => open(image)}
          >
            <span
              class="lanes relative block aspect-video w-full overflow-hidden border border-line bg-bg group-hover:border-hi"
            >
              <img
                src={image.sources[attempts[image.key] ?? 0]}
                alt=""
                loading="lazy"
                decoding="async"
                class="absolute inset-0 size-full object-contain"
                onerror={() => (attempts[image.key] = (attempts[image.key] ?? 0) + 1)}
              />
            </span>
            <span class="truncate text-xs font-bold group-hover:text-hi">{label(image)}</span>
          </button>
        </li>
      {/each}
    </ul>
  </Section>
{/if}
