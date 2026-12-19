<script lang="ts">
  import FixtureView from "#lib/views/mysekai/FixtureView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView><FixtureView {data} /></PageView>
