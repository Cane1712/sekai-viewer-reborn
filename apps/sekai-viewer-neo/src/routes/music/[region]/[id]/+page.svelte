<script lang="ts">
  import SongView from "#lib/views/song/SongView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView><SongView {data} /></PageView>
