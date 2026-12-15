<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    label: string;
    value?: string | number | null;
    /** The divider under the row; the last row of a block may leave it out. */
    divider?: boolean;
    /** Lets the value wrap under the label on narrow rows (long lists of chips). */
    wrap?: boolean;
    children?: Snippet;
  };

  let { label, value, divider = true, wrap = false, children }: Props = $props();
</script>

<dl class="cv-grid-out-row" class:flex-wrap={wrap}>
  <dt class="cv-grid-out-label">{label}</dt>
  <dd class="cv-grid-out-value">
    {#if children}{@render children()}{:else}{value ?? ""}{/if}
  </dd>
</dl>
{#if divider}<hr class="cv-grid-out-divider" />{/if}
