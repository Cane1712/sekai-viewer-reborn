<!-- The row stays hidden until a HEAD request finds the chart, so a song without a chart for this
     difficulty shows no broken link. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { ImageViewer, type ClassicViewerLabels } from "@platform/ui-classic";
  import { onMount } from "svelte";

  type Props = {
    svgUrl: string;
    pngUrl: string;
    label: string;
    previewAlt: string;
    viewerLabels: ClassicViewerLabels;
    /** Called once the chart is known to be missing. */
    onmissing?: () => void;
  };

  let { svgUrl, pngUrl, label, previewAlt, viewerLabels, onmissing }: Props = $props();

  let status = $state<"checking" | "available" | "missing">("checking");
  let viewerOpen = $state(false);
  let viewerIndex = $state(0);

  onMount(() => {
    let active = true;
    void fetch(svgUrl, { method: "HEAD" })
      .then((response) => {
        if (!active) return;
        status = response.ok ? "available" : "missing";
      })
      .catch(() => {
        if (active) status = "missing";
      })
      .finally(() => {
        if (active && status === "missing") onmissing?.();
      });
    return () => {
      active = false;
    };
  });
</script>

{#if status === "available"}
  <div class="flex flex-col gap-2">
    <div class="flex flex-row items-center justify-between">
      <span class="cv-subtitle1 font-semibold">{label}</span>
      <div class="flex items-center gap-4">
        {#each [{ href: svgUrl, text: "SVG" }, { href: pngUrl, text: "PNG" }] as link (link.text)}
          <a
            href={link.href}
            target="_blank"
            rel="noopener noreferrer"
            class="cv-anchor inline-flex items-center no-underline hover:underline"
          >
            <span class="cv-body1">{link.text}</span>
            <Icon icon="mdi:open-in-new" width="24" height="24" aria-hidden="true" />
          </a>
        {/each}
      </div>
    </div>
    <button
      type="button"
      class="cv-card block w-full cursor-zoom-in overflow-x-auto p-0"
      aria-label={previewAlt}
      aria-haspopup="dialog"
      onclick={() => {
        viewerIndex = 0;
        viewerOpen = true;
      }}
    >
      <img src={svgUrl} alt={previewAlt} class="block h-48 max-w-none" loading="lazy" />
    </button>
  </div>
  <hr class="cv-grid-out-divider" />
  <ImageViewer
    bind:open={viewerOpen}
    bind:index={viewerIndex}
    images={[{ src: svgUrl, alt: previewAlt, downloadHref: pngUrl }]}
    labels={viewerLabels}
  />
{/if}
