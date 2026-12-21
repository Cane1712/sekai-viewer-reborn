<script lang="ts">
  // Event › Ranking once the snapshot is in: the top 100 with their leader cards, or every border
  // with its speed per hour; and a chart of the ranks the visitor picks, with the NOW line and,
  // while the event runs, a forecast to its end with its likely range. The list and the chart's
  // ranks and time range live in the view's URL (`?list=borders`, `?chart=10,100`, `?span=1d`). While the event runs, the
  // ranking refreshes itself (`live-ranking.svelte.ts`) and shows what moved. Under the chart,
  // Compare lays one rank of other events over this one (`RankingCompare`).
  import { onMount, untrack } from "svelte";
  import { flip } from "svelte/animate";
  import type { RankingPoint } from "@platform/sekai-domain";
  import Segmented from "#lib/components/Segmented.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { formatDateTime, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { EventDetailData, RankingTier } from "#lib/server/loaders/events.js";
  import { fxOn, motionScale } from "#lib/motion/motion-on.js";
  import { pauseOffscreen } from "#lib/motion/pause-offscreen.js";
  import ShowMore from "#lib/views/library/ShowMore.svelte";
  import { useView, withParam } from "../view-context.js";
  import RankingChart from "./RankingChart.svelte";
  import RankingCompare from "./RankingCompare.svelte";
  import RollingNumber from "./RollingNumber.svelte";
  import { borderChanges, playerKeys, tierChanges } from "./live-ranking-changes.js";
  import { LIVE_CHECK_MS, LiveRanking } from "./live-ranking.svelte.js";
  import {
    chartParam,
    chartRankOptions,
    chartSpans,
    chartWindow,
    parseChartSpan,
    type ChartSpan,
    gapAbove,
    linearProjection,
    loadRankingForecast,
    loadRankingGraph,
    parseChartRanks,
    toggleChartRank,
    type RankingSeries
  } from "./ranking-data.js";
  import { monotoneForecasts, type RankingForecast } from "./ranking-forecast.js";

  let {
    data,
    updatedAt,
    tiers,
    now
  }: { data: EventDetailData; updatedAt: number; tiers: readonly RankingTier[]; now: number } =
    $props();
  const text = useText();
  const view = useView();

  const event = $derived(data.event);
  const region = $derived(data.region);
  const end = $derived(event.aggregateAt ?? event.closedAt);
  const live = $derived(end !== null && now < end);

  // The snapshot shown: the streamed one, then each newer one while the event runs.
  const feed = new LiveRanking(untrack(() => ({ updatedAt, tiers })));
  $effect(() => {
    if (!live) return;
    const key = `${region}/${event.id}`;
    return feed.start(`/api/ranking/${key}/latest`, () => {
      // Each chosen rank's line gains the new snapshot's point.
      for (const rank of chosen) {
        const points = graphs[`${key}/${rank}`];
        const tier = feed.tiers.find((item) => item.rank === rank);
        if (!points || !tier || (points.at(-1)?.at ?? 0) >= feed.updatedAt) continue;
        graphs[`${key}/${rank}`] = [...points, { at: feed.updatedAt, score: tier.score }];
      }
    });
  });
  // The countdown to the next check ticks every second while live.
  let tick = $state(untrack(() => now));
  $effect(() => {
    if (!live) return;
    tick = Date.now();
    const timer = setInterval(() => (tick = Date.now()), 1000);
    return () => clearInterval(timer);
  });
  /** Seconds to the next check, shown "0:42" in step with the bar under the title. */
  const nextCheck = $derived.by(() => {
    if (!live || feed.checkedAt === 0) return null;
    const seconds = Math.max(0, Math.ceil((feed.checkedAt + LIVE_CHECK_MS - tick) / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
  });
  const asOf = $derived(
    text().f("event.rank.updated", { time: formatDateTime(feed.updatedAt, text().locale) })
  );
  const keys = $derived(playerKeys(feed.tiers));
  const changes = $derived(feed.previous ? tierChanges(feed.previous, feed.tiers) : null);
  const changedBorders = $derived(feed.previous ? borderChanges(feed.previous, feed.tiers) : null);
  const moveDuration = () => (fxOn("live") ? 600 * motionScale() : 0);
  const number = (value: number): string => formatNumber(value, text().locale);

  type List = "top" | "borders";
  const list: List = $derived(
    view.url().searchParams.get("list") === "borders" ? "borders" : "top"
  );
  const setList = (value: List): void =>
    view.setUrl(withParam(view.url(), "list", value === "top" ? null : value));

  const top = $derived(
    feed.tiers.flatMap((tier, index) => (tier.rank <= 100 ? [{ tier, key: keys[index] }] : []))
  );
  const borders = $derived(feed.tiers.filter((tier) => tier.rank >= 100));
  const topTiers = $derived(top.map((row) => row.tier));
  /** Rows of the top 100 at a time. */
  const RANK_BATCH = 10;
  let limit = $state(RANK_BATCH);

  const options = $derived(chartRankOptions(feed.tiers));
  const chosen = $derived(parseChartRanks(view.url().searchParams.get("chart"), options));
  // Graphs by `region/event/rank`: points, null when it failed, missing while it loads.
  const graphs = $state<Record<string, readonly RankingPoint[] | null>>({});
  const toggle = (rank: number): void => {
    const key = `${region}/${event.id}/${rank}`;
    if (graphs[key] === null) delete graphs[key];
    view.setUrl(withParam(view.url(), "chart", chartParam(toggleChartRank(chosen, rank), options)));
  };
  // The chart's time range: one day on phones and the whole event elsewhere unless chosen; a
  // drag moves it (not kept in the URL).
  let phone = $state(false);
  onMount(() => {
    const query = matchMedia("(max-width: 63.99rem)");
    phone = query.matches;
    const change = () => (phone = query.matches);
    query.addEventListener("change", change);
    return () => query.removeEventListener("change", change);
  });
  const span = $derived(parseChartSpan(view.url().searchParams.get("span"), phone));
  let shift = $state(0);
  const frame = $derived({ start: event.startAt ?? 0, end: end ?? 0, now });
  const shown = $derived(chartWindow(frame, span, shift));
  const setSpan = (value: ChartSpan): void => {
    shift = 0;
    const fallback = parseChartSpan(null, phone);
    view.setUrl(withParam(view.url(), "span", value === fallback ? null : value));
  };
  const pan = (ms: number): void => {
    shift = chartWindow(frame, span, shift + ms).shift;
  };
  const spanLabel = (value: ChartSpan): string =>
    value === "all"
      ? text().t("event.rank.spanAll")
      : value.endsWith("d")
        ? text().f("event.rank.spanDays", { count: Number.parseInt(value) })
        : text().f("event.rank.spanHours", { count: Number.parseInt(value) });
  const clearChart = (): void => {
    view.setUrl(withParam(view.url(), "chart", chartParam([], options)));
  };
  $effect(() => {
    for (const rank of chosen) {
      const key = `${region}/${event.id}/${rank}`;
      if (untrack(() => key in graphs)) continue;
      loadRankingGraph(region, event.id, rank).then(
        (points) => {
          graphs[key] = points;
        },
        () => {
          graphs[key] = null;
        }
      );
    }
  });
  const series = $derived(
    [...chosen]
      .sort((a, b) => a - b)
      .flatMap((rank): RankingSeries[] => {
        const points = graphs[`${region}/${event.id}/${rank}`];
        return points ? [{ rank, points }] : [];
      })
  );
  const chartLoading = $derived(
    chosen.some((rank) => !(`${region}/${event.id}/${rank}` in graphs))
  );
  // While the event runs: each chosen rank's forecast (null when it failed), by the graphs' key.
  const forecasts = $state<Record<string, RankingForecast | null>>({});
  $effect(() => {
    if (!live) return;
    for (const rank of chosen) {
      const key = `${region}/${event.id}/${rank}`;
      if (untrack(() => key in forecasts)) continue;
      loadRankingForecast(region, event.id, rank).then(
        (forecast) => {
          forecasts[key] = forecast;
        },
        () => {
          forecasts[key] = null;
        }
      );
    }
  });
  // No rank's forecast above a higher place's; a failed forecast keeps the straight line at the
  // last day's speed.
  const forecastByRank = $derived(
    new Map(
      monotoneForecasts(
        series.flatMap((line) => {
          const forecast = forecasts[`${region}/${event.id}/${line.rank}`];
          return forecast && forecast.path.length > 1 ? [forecast] : [];
        })
      ).map((forecast) => [forecast.rank, forecast])
    )
  );
  const projections = $derived(
    live && end !== null
      ? series.flatMap((line): RankingSeries[] => {
          const forecast = forecastByRank.get(line.rank);
          if (forecast) return [{ rank: line.rank, points: forecast.path }];
          if (forecasts[`${region}/${event.id}/${line.rank}`] !== null) return [];
          const points = linearProjection(line.points, end);
          return points ? [{ rank: line.rank, points }] : [];
        })
      : []
  );
  const ranges = $derived(
    live
      ? [...forecastByRank.values()].flatMap((forecast) =>
          forecast.p10 !== null && forecast.p90 !== null
            ? [{ rank: forecast.rank, low: forecast.p10, high: forecast.p90 }]
            : []
        )
      : []
  );
</script>

{#snippet nextCheckMark()}
  <span class="shrink-0 font-mono text-xs text-muted tabular-nums" title={asOf}
    >{text().f("event.rank.nextCheck", { time: nextCheck ?? "" })}<span class="sr-only">
      · {asOf}</span
    ></span
  >
{/snippet}

{#snippet liveMark()}
  <span
    use:pauseOffscreen
    class="inline-flex shrink-0 items-center gap-1.5 px-1.5 py-0.5 font-mono text-[10px] font-black tracking-wider text-now uppercase ring-1 ring-now"
  >
    <span class="live-dot relative size-1.5 bg-now" aria-hidden="true"></span>
    {text().t("event.rank.live")}
  </span>
{/snippet}

<Section
  title={text().t(live ? "event.rank.titleLive" : "event.rank.titleFinal")}
  badge={live ? liveMark : undefined}
  meta={live ? undefined : asOf}
  action={live && nextCheck !== null ? nextCheckMark : undefined}
>
  {#if live}
    <div class="live-bar h-0.5 overflow-hidden bg-line" aria-hidden="true">
      {#key feed.checkedAt}
        <span class="live-fill block h-full bg-now" style:--live-check={`${LIVE_CHECK_MS}ms`}
        ></span>
      {/key}
    </div>
  {/if}
  {#if top.length > 0 && borders.length > 0}
    <Segmented
      label={text().t("event.rank.list")}
      options={[
        { value: "top", label: text().t("event.rank.top") },
        { value: "borders", label: text().t("event.rank.borders") }
      ]}
      value={list}
      onchange={setList}
    />
  {/if}
  {#if list === "top" && top.length > 0}
    <ol class="flex flex-col gap-px border border-line bg-line">
      {#each top.slice(0, limit) as { tier, key }, index (key)}
        {@const gap = live ? gapAbove(topTiers, index) : null}
        {@const change = changes?.get(key)}
        <li
          animate:flip={{ duration: moveDuration }}
          class="relative grid grid-cols-[2rem_2.5rem_1fr_auto] items-center gap-2.5 bg-surf px-3 py-1.5"
        >
          {#key feed.updatedAt}
            {#if change?.scored}<span class="live-flash" aria-hidden="true"></span>{/if}
          {/key}
          <span class="flex flex-col items-end gap-0.5">
            <span class="font-mono text-sm leading-none font-black text-hi">{tier.rank}</span>
            {#if change?.moved}
              <span
                class={[
                  "font-mono text-[10px] leading-none font-bold",
                  change.moved > 0 ? "text-now" : "text-muted"
                ]}>{change.moved > 0 ? "▲" : "▼"}{Math.abs(change.moved)}</span
              >
            {/if}
          </span>
          {#if tier.card?.assetBundleName}
            <CardThumb card={tier.card} trained={tier.card.trained} {region} class="size-10" />
          {:else}
            <span class="size-10 bg-line" aria-hidden="true"></span>
          {/if}
          <span class="truncate text-sm font-bold">{tier.name ?? "—"}</span>
          <span class="flex flex-col items-end">
            <span class="font-mono text-sm font-bold"
              ><RollingNumber value={tier.score} format={number} /></span
            >
            {#if gap !== null}
              <span class="font-mono text-[11px] text-muted"
                >{text().f("event.rank.gap", { value: formatNumber(gap, text().locale) })}</span
              >
            {/if}
          </span>
        </li>
      {/each}
    </ol>
    <ShowMore
      list={{
        items: topTiers.slice(0, limit),
        hasNext: limit < top.length,
        loading: false,
        failed: false,
        total: top.length,
        more: async () => {
          limit += RANK_BATCH;
        }
      }}
    />
  {:else}
    <ul class="flex flex-col gap-px border border-line bg-line">
      {#each borders.length > 0 ? borders : feed.tiers as tier (tier.rank)}
        <li class="relative grid grid-cols-[4.5rem_1fr_auto] items-center gap-3 bg-surf px-3 py-2">
          {#key feed.updatedAt}
            {#if changedBorders?.has(tier.rank)}<span class="live-flash" aria-hidden="true"
              ></span>{/if}
          {/key}
          <span class="font-mono text-sm font-black text-hi">T{tier.rank}</span>
          <span class="font-mono font-bold"
            ><RollingNumber value={tier.score} format={number} /></span
          >
          <span class="font-mono text-xs text-muted">
            {#if live && tier.speed !== null}
              <RollingNumber
                value={Math.round(tier.speed)}
                format={(value) => text().f("event.rank.speed", { value: number(value) })}
              />
            {/if}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</Section>

{#if event.startAt !== null && end !== null && options.length > 0}
  <Section title={text().t("event.rank.chartTitle")}>
    <div class="relative border border-line bg-surf p-2" aria-busy={chartLoading}>
      {#if chartLoading}
        <span class="nav-progress absolute inset-x-0 top-0 h-0.75" aria-hidden="true"></span>
      {/if}
      {#if series.length > 0}
        <RankingChart
          {series}
          {projections}
          {ranges}
          start={event.startAt}
          {end}
          from={shown.from}
          to={shown.to}
          {now}
          {live}
          onpan={span === "all" ? undefined : pan}
        />
      {:else if chartLoading || chosen.length === 0}
        <div class="lanes h-48"></div>
      {:else}
        <p class="lanes p-5 text-sm text-muted">{text().t("event.rank.chartFailed")}</p>
      {/if}
    </div>
    <div class="flex gap-1.5" role="group" aria-label={text().t("event.rank.span")}>
      {#each chartSpans as value (value)}
        <Chip pressed={span === value} onclick={() => setSpan(value)} class="font-mono"
          >{spanLabel(value)}</Chip
        >
      {/each}
    </div>
    <div
      class="no-scrollbar -mx-4 flex gap-1.5 overflow-x-auto px-4 lg:-mx-5 lg:px-5"
      role="group"
      aria-label={text().t("event.rank.chartRanks")}
    >
      {#each options as rank (rank)}
        <Chip pressed={chosen.includes(rank)} onclick={() => toggle(rank)} class="font-mono"
          >T{rank}</Chip
        >
      {/each}
    </div>
    <button
      type="button"
      class="press self-start px-2 py-1 text-xs font-bold text-muted hover:text-hi disabled:opacity-40"
      disabled={chosen.length === 0}
      onclick={clearChart}>{text().t("event.rank.chartClear")}</button
    >
  </Section>
{/if}

{#if event.startAt !== null && end !== null && options.length > 0}
  <RankingCompare
    {region}
    event={{
      id: event.id,
      name: event.name,
      eventType: event.eventType,
      unit: event.unit,
      startAt: event.startAt,
      endAt: end
    }}
    ranks={options}
    {now}
    {live}
  />
{/if}
