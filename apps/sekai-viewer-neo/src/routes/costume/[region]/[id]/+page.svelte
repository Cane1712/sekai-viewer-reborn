<script lang="ts">
  import CostumeView from "#lib/views/costume/CostumeView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView><CostumeView {data} /></PageView>
