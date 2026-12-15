<script lang="ts">
  import { Tooltip } from "@platform/ui-classic";

  type Props = {
    src: string | null;
    label: string;
    selected: boolean;
    onclick: () => void;
    /** Avatar size in px. */
    size?: number;
  };

  let { src, label, selected, onclick, size = 32 }: Props = $props();
</script>

<Tooltip title={label} placement="top">
  <button
    type="button"
    class={[
      "cv-icon-button cv-icon-button--small",
      selected ? "cv-icon-selected" : "cv-icon-not-selected"
    ]}
    aria-pressed={selected}
    aria-label={label}
    {onclick}
  >
    <span class="cv-avatar" style:width={`${size}px`} style:height={`${size}px`}>
      {#if src}
        <img {src} alt="" class="size-full object-contain" loading="lazy" decoding="async" />
      {:else}
        <span aria-hidden="true">{label.slice(0, 1)}</span>
      {/if}
    </span>
  </button>
</Tooltip>
