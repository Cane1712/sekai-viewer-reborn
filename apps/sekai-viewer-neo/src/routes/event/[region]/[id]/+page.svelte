<script lang="ts">
  import EventView from "#lib/views/event/EventView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView><EventView {data} /></PageView>
