<script lang="ts">
  import NowView from "#lib/views/now/NowView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<NowView {data} />
