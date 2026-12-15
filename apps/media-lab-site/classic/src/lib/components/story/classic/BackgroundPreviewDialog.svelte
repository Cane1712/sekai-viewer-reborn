<script lang="ts">
  import Icon from "@iconify/svelte";
  import { Dialog } from "@platform/ui-classic";

  interface Props {
    open: boolean;
    src: string;
    alt: string;
    labels: { title: string; download: string; openInNewWindow: string; close: string };
  }

  let { open = $bindable(), src, alt, labels }: Props = $props();

  // The scenario names a background `bg_a000101`; the file keeps that name.
  const fileName = $derived(src.split("/").at(-1)?.split("?")[0] || "background.webp");
</script>

<Dialog bind:open title={labels.title} maxWidth="lg" fullWidth>
  <img class="block h-auto w-full" {src} {alt} data-background-preview />
  {#snippet actions()}
    <a class="cv-button cv-link-plain" href={src} download={fileName}>
      <span class="cv-button__start-icon" aria-hidden="true"><Icon icon="mdi:download" /></span>
      {labels.download}
    </a>
    <a class="cv-button cv-link-plain" href={src} target="_blank" rel="noopener noreferrer">
      <span class="cv-button__start-icon" aria-hidden="true"><Icon icon="mdi:open-in-new" /></span>
      {labels.openInNewWindow}
    </a>
    <button type="button" class="cv-button" onclick={() => (open = false)}>{labels.close}</button>
  {/snippet}
</Dialog>
