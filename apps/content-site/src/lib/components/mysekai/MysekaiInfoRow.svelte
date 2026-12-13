<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    label,
    class: className = "",
    children
  }: { label: string; class?: string; children: Snippet } = $props();
</script>

<!-- One fact cell of a detail page's fact row: a muted label above a bold value. -->
<div class={`min-w-0 rounded-lg bg-(--archive-surface-sunken) px-3 py-2.5 ${className}`}>
  <dt class="text-xs text-(--archive-text-muted)">{label}</dt>
  <dd class="mt-0.5 text-sm font-bold wrap-anywhere text-(--archive-text-strong)">
    {@render children()}
  </dd>
</div>
