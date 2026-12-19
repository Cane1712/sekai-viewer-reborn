<script lang="ts">
  import ReaderView from "#lib/views/reader/ReaderView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView wide><ReaderView {data} /></PageView>
