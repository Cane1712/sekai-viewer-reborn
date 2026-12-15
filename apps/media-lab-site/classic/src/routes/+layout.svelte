<!-- SvelteKit's dev server looks for its built-in root layout relative to the working
     directory, which is the app folder; this root layout avoids that lookup. -->
<script lang="ts">
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}
