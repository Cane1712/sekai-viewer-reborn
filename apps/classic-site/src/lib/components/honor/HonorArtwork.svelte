<!-- Unlike `#lib` HonorArtwork, always draws the main slot scaled to the container's full width.
     The degree is drawn once it scrolls into view. -->
<script lang="ts">
  import { HonorDegree, type HonorDegreeAssetResolver } from "@platform/ui-shell";
  import type { CatalogueHonorDegree } from "#content/lib/honor-degree.js";

  let {
    degree,
    resolveAsset,
    label,
    imageUnavailableLabel,
    decorative = false
  }: {
    degree: CatalogueHonorDegree;
    resolveAsset: HonorDegreeAssetResolver;
    label: string;
    imageUnavailableLabel: string;
    decorative?: boolean;
  } = $props();

  let visible = $state(false);
  let failedDegree = $state.raw<CatalogueHonorDegree | null>(null);
  const honor = $derived(degree.main);

  function observe(node: HTMLDivElement) {
    const intersection =
      typeof IntersectionObserver === "undefined"
        ? null
        : new IntersectionObserver((entries) => {
            if (entries.some((entry) => entry.isIntersecting)) {
              visible = true;
              intersection?.disconnect();
            }
          });
    if (intersection) intersection.observe(node);
    else visible = true;
    const onError = (event: Event) => {
      if (event.target instanceof SVGElement && event.target.tagName === "image")
        failedDegree = degree;
    };
    node.addEventListener("error", onError, true);
    return {
      destroy() {
        intersection?.disconnect();
        node.removeEventListener("error", onError, true);
      }
    };
  }
</script>

<div use:observe class="flex aspect-19/4 w-full items-center overflow-hidden">
  {#if honor.kind === "empty" || failedDegree === degree}
    <span class="cv-body2 cv-text-secondary">{imageUnavailableLabel}</span>
  {:else if visible}
    {#key degree}
      <svelte:boundary>
        <HonorDegree
          {honor}
          {resolveAsset}
          slot="main"
          size="S"
          {label}
          {decorative}
          class="h-auto! w-full!"
        />
        {#snippet failed()}
          <span class="cv-body2 cv-text-secondary">{imageUnavailableLabel}</span>
        {/snippet}
      </svelte:boundary>
    {/key}
  {/if}
</div>
