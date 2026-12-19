<script lang="ts">
  import type { HonorDegreeAssetResolver } from "@platform/ui-shell";
  import type { Snippet } from "svelte";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";
  import type { CatalogueHonorDegree } from "#content/lib/honor-degree.js";
  import HonorArtwork from "./HonorArtwork.svelte";

  type Props = {
    degree: CatalogueHonorDegree | null;
    /** The title's name, the degree image's label. */
    label: string;
    region: SupportedRegion;
    resolveAsset: HonorDegreeAssetResolver;
    imageUnavailableLabel: string;
    anchorKey: string;
    onclick: () => void;
    children: Snippet;
  };

  let {
    degree,
    label,
    region,
    resolveAsset,
    imageUnavailableLabel,
    anchorKey,
    onclick,
    children
  }: Props = $props();
</script>

<button
  type="button"
  class="cv-card block w-full cursor-pointer p-0 text-left"
  data-list-anchor={anchorKey}
  aria-haspopup="dialog"
  {onclick}
>
  <span class="cv-card-content flex justify-center">
    {#if degree}
      <HonorArtwork {degree} {region} {resolveAsset} {label} {imageUnavailableLabel} decorative />
    {:else}
      <span class="cv-body2 cv-text-secondary">{imageUnavailableLabel}</span>
    {/if}
  </span>
  <!-- No top padding: the image block's own bottom padding is the gap, so the 380x80 strip is
       not followed by an empty band. -->
  <span class="cv-card-content block" style:padding-top="0" style:padding-bottom="16px"
    >{@render children()}</span
  >
</button>
