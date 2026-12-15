<script lang="ts">
  import "#classic/icons/routes/storyreader.js";
  import SelectorRoute from "#classic/components/story/classic/SelectorRoute.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<SelectorRoute kind="text" {data} />
