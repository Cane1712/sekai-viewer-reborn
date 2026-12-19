<script lang="ts">
  import UnitView from "#lib/views/unit/UnitView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView><UnitView {data} /></PageView>
