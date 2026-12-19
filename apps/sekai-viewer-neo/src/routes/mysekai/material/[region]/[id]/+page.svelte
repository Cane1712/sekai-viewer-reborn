<script lang="ts">
  import MaterialView from "#lib/views/mysekai/MaterialView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView><MaterialView {data} /></PageView>
