<script lang="ts">
  import SupportView from "#lib/views/about/SupportView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<SupportView enabled={data.supportersEnabled} supporters={data.supporters} />
