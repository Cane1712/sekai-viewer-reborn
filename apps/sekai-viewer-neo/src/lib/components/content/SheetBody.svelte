<script lang="ts">
  // The body of a small sheet (DESIGN.md › Layers): padded, its blocks 16 px apart, with room
  // under the last one for the phone's home bar.
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();
</script>

<div data-reveal class="flex flex-col gap-4 p-4 pb-8 lg:p-5">{@render children()}</div>
