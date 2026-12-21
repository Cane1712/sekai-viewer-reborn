<script lang="ts">
  import Empty from "#lib/components/content/Empty.svelte";
  // Event › Ranking (spec III.2.b): the latest ranking snapshot from sekai-api (the final one once
  // the event ended), streamed after the page.
  import type { EventDetailData } from "#lib/server/loaders/events.js";
  import { useText } from "#lib/i18n/context.js";
  import RankingBody from "./RankingBody.svelte";

  let { data, now }: { data: EventDetailData; now: number } = $props();
  const text = useText();
</script>

{#await data.ranking}
  <div class="flex flex-col gap-3" aria-busy="true">
    <div class="h-10 animate-pulse bg-line"></div>
    <div class="h-48 animate-pulse bg-line"></div>
  </div>
{:then ranking}
  {#if ranking.status === "available"}
    {#key `${data.region}/${data.event.id}`}
      <RankingBody {data} updatedAt={ranking.updatedAt} tiers={ranking.tiers} {now} />
    {/key}
  {:else}
    <Empty dashed>
      {text().t("event.rank.unavailable")}
    </Empty>
  {/if}
{/await}
