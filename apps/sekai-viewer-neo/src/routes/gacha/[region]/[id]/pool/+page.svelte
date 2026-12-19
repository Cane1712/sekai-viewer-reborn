<script lang="ts">
  import GachaPoolView from "#lib/views/gacha/GachaPoolView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView><GachaPoolView {data} /></PageView>
