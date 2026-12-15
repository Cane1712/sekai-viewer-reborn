<!--
  The shell lives in the (classic) group's layout. This file exists because SvelteKit's dev
  server looks for its built-in root layout relative to the working directory, which is the
  app folder and not this project's root; a root layout of our own avoids that lookup.
-->
<script lang="ts">
  import type { Snippet } from "svelte";

  let { children }: { children: Snippet } = $props();
</script>

{@render children()}
