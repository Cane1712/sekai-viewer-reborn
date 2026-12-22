<script lang="ts">
  import { useText } from "#lib/i18n/context.js";
  import VoteView from "#lib/views/vote/VoteView.svelte";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const text = useText();
</script>

<svelte:head><title>{text().f("page.title", { page: text().t("vote.title") })}</title></svelte:head>

<VoteView polls={data.polls} now={data.now} />
