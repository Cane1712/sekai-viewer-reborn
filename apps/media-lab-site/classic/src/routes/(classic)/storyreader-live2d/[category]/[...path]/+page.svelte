<script lang="ts">
  import "#classic/icons/routes/storyreader-live2d.js";
  import SelectorRoute from "#classic/components/story/classic/SelectorRoute.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
</script>

<SelectorRoute kind="live2d" {data} />
