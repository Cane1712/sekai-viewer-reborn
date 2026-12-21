<script lang="ts">
  // A list's result count at the end of its toolbar (DESIGN.md › Shape), read out as it changes.
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();
</script>

<span class="ml-auto font-mono text-xs text-muted" role="status">{@render children()}</span>
