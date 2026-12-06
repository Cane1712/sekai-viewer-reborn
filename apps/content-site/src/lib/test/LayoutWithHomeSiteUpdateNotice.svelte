<script lang="ts">
  import type { ComponentProps } from "svelte";
  import Layout from "../../routes/+layout.svelte";
  import HomeSiteUpdateNoticeConsumer from "./HomeSiteUpdateNoticeConsumer.svelte";

  let { data }: { data: ComponentProps<typeof Layout>["data"] } = $props();
</script>

<!-- The root layout with a page that renders the notice it receives through context. -->
<Layout {data}>
  <HomeSiteUpdateNoticeConsumer />
</Layout>
