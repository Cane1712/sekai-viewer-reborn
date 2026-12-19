<script lang="ts">
  import CardView from "#lib/views/card/CardView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView><CardView {data} /></PageView>
