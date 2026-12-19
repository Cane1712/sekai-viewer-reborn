<script lang="ts">
  import LibraryView from "#lib/views/library/LibraryView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<LibraryView {data} />
