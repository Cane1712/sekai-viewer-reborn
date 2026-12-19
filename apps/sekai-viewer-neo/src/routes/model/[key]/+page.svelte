<script lang="ts">
  import ModelView from "#lib/views/model/ModelView.svelte";
  import PageView from "#lib/views/PageView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<PageView wide><ModelView {data} /></PageView>
