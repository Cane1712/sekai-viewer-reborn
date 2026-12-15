<script lang="ts">
  import { HonorDegree, type HonorDegreeAssetResolver } from "@platform/ui-shell";
  import type { CatalogueHonorDegree } from "#lib/honor-degree.js";
  let {
    degree,
    resolveAsset,
    label,
    imageUnavailableLabel,
    decorative = false,
    variant = "auto"
  }: {
    degree: CatalogueHonorDegree;
    resolveAsset: HonorDegreeAssetResolver;
    label: string;
    imageUnavailableLabel: string;
    decorative?: boolean;
    variant?: "main" | "sub" | "auto";
  } = $props();
  // The main slot scales down with its container; only below this width is it too small
  // to read, and the smaller sub slot takes over.
  const MAIN_SLOT_MIN_WIDTH = 200;
  let visible = $state(false);
  let narrow = $state(false);
  let failedPreview = $state.raw<{ degree: CatalogueHonorDegree; sub: boolean } | null>(null);
  const sub = $derived(variant === "sub" || (variant === "auto" && narrow));
  const honor = $derived(sub ? degree.sub : degree.main);
  function observe(node: HTMLDivElement) {
    const resize =
      typeof ResizeObserver === "undefined"
        ? null
        : new ResizeObserver(([entry]) => {
            narrow = entry.contentRect.width < MAIN_SLOT_MIN_WIDTH;
          });
    resize?.observe(node);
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
        failedPreview = { degree, sub };
    };
    node.addEventListener("error", onError, true);
    return {
      destroy() {
        resize?.disconnect();
        intersection?.disconnect();
        node.removeEventListener("error", onError, true);
      }
    };
  }
</script>

<!-- The main slot fills the available width up to its full 380px size; the sub slot, used
     below MAIN_SLOT_MIN_WIDTH, keeps its small fixed size. -->
<div
  use:observe
  class="flex w-full max-w-95 items-center overflow-hidden {sub
    ? 'h-14 justify-center'
    : 'aspect-19/4'}"
>
  {#if honor.kind === "empty" || (failedPreview?.degree === degree && failedPreview.sub === sub)}
    <span class="text-sm text-(--archive-text-muted)">{imageUnavailableLabel}</span>
  {:else if visible}
    {#key degree}
      <svelte:boundary>
        <HonorDegree
          {honor}
          {resolveAsset}
          slot={sub ? "sub1" : "main"}
          size="S"
          {label}
          {decorative}
          class={sub ? "" : "h-auto! w-full!"}
        />
        {#snippet failed()}
          <span class="text-sm text-(--archive-text-muted)">{imageUnavailableLabel}</span>
        {/snippet}
      </svelte:boundary>
    {/key}
  {/if}
</div>
