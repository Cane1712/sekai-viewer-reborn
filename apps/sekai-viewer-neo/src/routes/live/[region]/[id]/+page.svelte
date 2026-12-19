<script lang="ts">
  import VirtualLiveView from "#lib/views/live/VirtualLiveView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView><VirtualLiveView {data} /></PageView>
