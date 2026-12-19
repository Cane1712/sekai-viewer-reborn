<script lang="ts">
  import GachaView from "#lib/views/gacha/GachaView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView><GachaView {data} /></PageView>
