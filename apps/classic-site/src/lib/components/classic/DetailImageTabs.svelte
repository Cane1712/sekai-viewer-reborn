<!-- A detail page's art strip: scrollable tabs, one image each; clicking an image opens the
     viewer on it, with every tab's image to page through. -->
<script lang="ts" module>
  export type DetailImageTab = {
    value: string;
    label: string;
    src: string;
    alt: string;
    /** Shows the whole image (trimmed art) instead of filling the 16:9 box. */
    contain?: boolean;
    /** This tab's image box height as a share of its width; defaults to the strip's `ratio`. */
    ratio?: string;
    /** The viewer's download link; defaults to `src`. */
    downloadHref?: string;
  };
</script>

<script lang="ts">
  import {
    ImageViewer,
    TabPanel,
    Tabs,
    type ClassicViewerImage,
    type ClassicViewerLabels
  } from "@platform/ui-classic";
  import Icon from "@iconify/svelte";

  type Props = {
    tabs: readonly DetailImageTab[];
    /** The selected tab (bindable); defaults to the first. */
    value?: string;
    idPrefix: string;
    ariaLabel: string;
    viewerLabels: ClassicViewerLabels;
    /** The image box's height as a share of its width (56.25% by default). */
    ratio?: string;
    /**
     * A gallery of the other art kinds. A button under the strip loads them (`load` checks
     * which exist) and opens the viewer on the first, after the tabs' images.
     */
    gallery?: { label: string; load: () => Promise<ClassicViewerImage[]> };
    /** An "open in new window" link per image in the viewer. */
    openInNewWindow?: boolean;
  };

  let {
    tabs,
    value = $bindable(""),
    idPrefix,
    ariaLabel,
    viewerLabels,
    ratio = "56.25%",
    gallery,
    openInNewWindow = false
  }: Props = $props();

  $effect.pre(() => {
    if (!tabs.some((tab) => tab.value === value) && tabs[0]) value = tabs[0].value;
  });

  let viewerOpen = $state(false);
  let viewerIndex = $state(0);
  let extraImages = $state<ClassicViewerImage[]>([]);
  let galleryLoading = $state(false);
  const images = $derived(
    [
      ...tabs.map((tab): ClassicViewerImage => ({
        src: tab.src,
        alt: tab.alt,
        downloadHref: tab.downloadHref ?? tab.src
      })),
      ...extraImages
    ].map((image) =>
      openInNewWindow ? { ...image, openHref: image.openHref ?? image.src } : image
    )
  );
  const openGallery = async (): Promise<void> => {
    if (!gallery || galleryLoading) return;
    galleryLoading = true;
    try {
      extraImages = await gallery.load();
    } catch {
      extraImages = [];
    } finally {
      galleryLoading = false;
    }
    openViewer(extraImages.length > 0 ? tabs.length : 0);
  };
  const openViewer = (index: number): void => {
    viewerIndex = index;
    viewerOpen = true;
  };
</script>

<div class="cv-paper cv-elevation-1">
  <Tabs
    tabs={tabs.map((tab) => ({ value: tab.value, label: tab.label }))}
    bind:value
    {idPrefix}
    {ariaLabel}
    variant="scrollable"
  />
  {#each tabs as tab, index (tab.value)}
    <!-- The panels keep a 24px padding around the image, matching the original layout. -->
    <TabPanel {idPrefix} value={tab.value} selected={value}>
      <button
        type="button"
        class="cv-card block w-full cursor-zoom-in p-0"
        aria-label={tab.alt}
        aria-haspopup="dialog"
        onclick={() => openViewer(index)}
      >
        <span class="cv-card-media relative block" style:padding-top={tab.ratio ?? ratio}>
          <img
            src={tab.src}
            alt=""
            class={["absolute inset-0 size-full", tab.contain ? "object-contain" : "object-cover"]}
            decoding="async"
          />
        </span>
      </button>
    </TabPanel>
  {/each}
  {#if gallery}
    <div class="flex justify-end px-4 pb-2">
      <button
        type="button"
        class="cv-button cv-button--small"
        aria-haspopup="dialog"
        aria-busy={galleryLoading}
        disabled={galleryLoading}
        onclick={() => void openGallery()}
      >
        <span class="cv-button__start-icon">
          <Icon icon="mdi:image-multiple" width="18" height="18" aria-hidden="true" />
        </span>
        {gallery.label}
      </button>
    </div>
  {/if}
</div>
<ImageViewer bind:open={viewerOpen} bind:index={viewerIndex} {images} labels={viewerLabels} />
