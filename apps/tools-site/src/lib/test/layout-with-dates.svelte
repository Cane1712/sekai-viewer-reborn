<script lang="ts">
  import Layout from "../../routes/+layout.svelte";
  import type { LayoutData } from "../../routes/$types";
  import RankingHistoryChart from "#lib/components/RankingHistoryChart.svelte";
  import DateConsumer from "./date-consumer.svelte";

  type Props = {
    data: LayoutData;
    value: number;
    points: { rank: number; userId: string; userName: string; score: number; timestamp: string }[];
  };

  let { data, value, points }: Props = $props();
</script>

<!-- The real root layout around components that read its date and time format context. -->
<Layout {data}>
  <DateConsumer {value} />
  <RankingHistoryChart
    {points}
    locale="en"
    scoreLabel="Score"
    timeLabel="Time"
    ariaLabel="History"
    nameChangeLabel={"{previousName} → {nextName} at {time}"}
    nameChangeLegend="Name change"
    rank={1}
  />
</Layout>
