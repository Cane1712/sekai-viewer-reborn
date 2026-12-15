<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    selected: boolean;
    onclick: () => void;
    label?: string;
    /** The accessible name when the visible label is only images. */
    ariaLabel?: string;
    disabled?: boolean;
    children?: Snippet;
  };

  let { selected, onclick, label, ariaLabel, disabled = false, children }: Props = $props();
</script>

<button
  type="button"
  class={["cv-chip cv-chip--clickable", selected && "cv-chip--primary"]}
  aria-pressed={selected}
  aria-label={ariaLabel}
  {disabled}
  {onclick}
>
  <span class="cv-chip__label inline-flex items-center">
    {#if children}{@render children()}{:else}{label}{/if}
  </span>
</button>
