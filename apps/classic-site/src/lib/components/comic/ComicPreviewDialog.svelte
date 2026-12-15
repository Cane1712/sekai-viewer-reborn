<script lang="ts">
  import {
    ImageViewer,
    type ClassicViewerImage,
    type ClassicViewerLabels
  } from "@platform/ui-classic";
  import type { ComicItem } from "#content/lib/domain/comic.js";
  import {
    getComicLanguageDownloadURL,
    getComicLanguageImageURL,
    type ComicLanguage
  } from "./comic-language.js";

  let {
    open = $bindable(false),
    index = $bindable(0),
    comics,
    language,
    labels,
    openLabel
  }: {
    open?: boolean;
    index?: number;
    comics: readonly ComicItem[];
    language: ComicLanguage;
    labels: ClassicViewerLabels;
    /** Accessible name of the "open in new window" link. */
    openLabel?: string;
  } = $props();

  const images = $derived(
    comics.map((comic): ClassicViewerImage => ({
      src: getComicLanguageImageURL(comic.assetbundleName, language) ?? "",
      alt: comic.title ?? "",
      downloadHref: getComicLanguageDownloadURL(comic.assetbundleName, language) ?? undefined,
      openHref: getComicLanguageImageURL(comic.assetbundleName, language) ?? undefined,
      openLabel
    }))
  );
</script>

{#if images.length > 0}
  <ImageViewer bind:open bind:index {images} {labels} />
{/if}
