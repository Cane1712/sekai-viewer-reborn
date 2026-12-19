<script lang="ts">
  // Ranking scores over the event's period: one line per rank and the accent NOW line, the
  // judgment line of the playfield (spec V). `projections` draws a dashed line per rank from its
  // last point to the end, such as a forecast; `ranges` a bracket at the end from its low to its
  // high final. While `live`, the lines draw in from the left, each line's newest point pulses and
  // a light runs along the projections toward the end (settings › Animations › Live effects).
  // It shows `from`–`to` of the event, with the scores scaled to what is in view; with `onpan`,
  // dragging sideways moves that range. It draws at its own width, one unit a pixel, so its
  // labels keep their size on every screen; date labels thin out to stay apart.
  import { formatMonthDay, formatTime } from "#lib/format.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import { pauseOffscreen } from "#lib/motion/pause-offscreen.js";
  import { useText } from "#lib/i18n/context.js";
  import { shortPoints } from "./event-data.js";
  import { pointsInWindow, timeTicks, type RankingSeries } from "./ranking-data.js";

  let {
    series,
    projections = [],
    ranges = [],
    start,
    end,
    from = start,
    to = end,
    now,
    live = false,
    onpan,
    class: className = ""
  }: {
    series: readonly RankingSeries[];
    /** Dashed lines, matched to `series` by rank. */
    projections?: readonly RankingSeries[];
    /** Likely finals, matched to `series` by rank. */
    ranges?: readonly { readonly rank: number; readonly low: number; readonly high: number }[];
    start: number;
    end: number;
    /** The part of the event in view; the whole event by default. */
    from?: number;
    to?: number;
    now: number;
    live?: boolean;
    /** Called while dragging sideways, with the time to move the range by (ms). */
    onpan?: (ms: number) => void;
    class?: string;
  } = $props();
  const text = useText();
  const id = $props.id();

  // Measured once mounted; the server draws at a common width.
  let measured = $state(0);
  const width = $derived(Math.max(240, measured || 600));
  const height = 240;
  // The right margin holds the rank labels: room for the longest (11 px mono, about 7 px a
  // character) after LABEL_INSET.
  const LABEL_INSET = 6;
  const pad = $derived({
    left: 56,
    right: Math.max(
      44,
      LABEL_INSET + 4 + 7 * Math.max(0, ...series.map((line) => `T${line.rank}`.length))
    ),
    top: 12,
    bottom: 24
  });
  const plotWidth = $derived(width - pad.left - pad.right);
  const plotHeight = $derived(height - pad.top - pad.bottom);
  /** The least room between two date labels (px). */
  const LABEL_GAP = 44;

  const span = $derived(Math.max(1, to - from));
  const view = $derived({ from, to });
  // The points in view (and one on each side), so the scale fits what is shown.
  const shownSeries = $derived(
    series.map((line) => ({ ...line, points: pointsInWindow(line.points, view) }))
  );
  const shownProjections = $derived(
    projections.map((line) => ({ ...line, points: pointsInWindow(line.points, view) }))
  );
  // The likely finals sit at the end: only when the end is in view.
  const shownRanges = $derived(to >= end ? ranges : []);
  const top = $derived(
    Math.max(
      1,
      ...[...shownSeries, ...shownProjections].flatMap((line) =>
        line.points.map((point) => point.score)
      ),
      ...shownRanges.map((range) => range.high)
    ) * 1.05
  );
  const x = (at: number): number => pad.left + ((at - from) / span) * plotWidth;
  const y = (score: number): number => pad.top + plotHeight - (score / top) * plotHeight;
  const path = (points: RankingSeries["points"]): string =>
    points.map((point) => `${x(point.at).toFixed(1)},${y(point.score).toFixed(1)}`).join(" ");

  // Lines fade from the highest place down; a projection takes its rank's line's opacity.
  const opacity = $derived.by(() => {
    const ranks = [...new Set(series.map((line) => line.rank))].sort((a, b) => a - b);
    const step = 0.6 / Math.max(1, ranks.length - 1);
    return new Map(ranks.map((rank, index) => [rank, 1 - index * step]));
  });
  const lines = $derived(
    shownSeries.map((line) => ({
      rank: line.rank,
      opacity: opacity.get(line.rank) ?? 1,
      path: path(line.points),
      last: line.points.at(-1)
    }))
  );
  const dashed = $derived(
    shownProjections.map((line) => ({
      rank: line.rank,
      opacity: opacity.get(line.rank) ?? 1,
      path: path(line.points)
    }))
  );
  const endX = $derived(pad.left + plotWidth);
  // The score where a line leaves the plot: at its projection's end, or at the right edge, or
  // at its last point if it stops before that.
  const scoreAtEdge = (points: RankingSeries["points"]): number | null => {
    const last = points.at(-1);
    if (!last) return null;
    if (last.at <= to) return last.score;
    const after = points.findIndex((point) => point.at > to);
    const before = points[after - 1];
    if (!before) return points[after].score;
    const share = (to - before.at) / (points[after].at - before.at);
    return before.score + share * (points[after].score - before.score);
  };
  // The rank labels in the right margin, level with where their lines leave the plot and
  // pushed apart so close lines keep readable labels.
  const LABEL_STEP = 12;
  const labelY = $derived.by(() => {
    const placed = shownSeries
      .map((line) => {
        const projection = shownProjections.find((dashed) => dashed.rank === line.rank);
        const score = scoreAtEdge([...line.points, ...(projection?.points ?? [])]);
        return score === null ? null : { rank: line.rank, y: y(score) + 4 };
      })
      .filter((label) => label !== null)
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < placed.length; i += 1)
      placed[i].y = Math.max(placed[i].y, placed[i - 1].y + LABEL_STEP);
    const floor = pad.top + plotHeight + 4;
    const overflow = (placed.at(-1)?.y ?? 0) - floor;
    if (overflow > 0) for (const label of placed) label.y -= overflow;
    return new Map(placed.map((label) => [label.rank, label.y]));
  });
  const brackets = $derived(
    shownRanges.map((range) => {
      const high = y(range.high).toFixed(1);
      const low = y(range.low).toFixed(1);
      return {
        rank: range.rank,
        opacity: opacity.get(range.rank) ?? 1,
        path: `M${endX - 3},${high} h6 M${endX},${high} V${low} M${endX - 3},${low} h6`
      };
    })
  );
  // Grid lines at round steps (1, 2 or 5 × a power of ten), about four of them.
  const grid = $derived.by(() => {
    const highest = top / 1.05;
    const rough = highest / 4;
    const power = 10 ** Math.floor(Math.log10(Math.max(1, rough)));
    const step = ([1, 2, 5, 10].find((factor) => factor * power >= rough) ?? 10) * power;
    return Array.from({ length: Math.floor(highest / step) }, (_, index) => (index + 1) * step);
  });
  const ticks = $derived(timeTicks(view, start, displayTimeZone.current));
  // Every how many ticks a label goes: six at most, and never closer than LABEL_GAP.
  const labelEvery = $derived.by(() => {
    const gap = ticks.length > 1 ? ((ticks[1].at - ticks[0].at) / span) * plotWidth : Infinity;
    return Math.max(1, Math.ceil(ticks.length / 6), Math.ceil(LABEL_GAP / gap));
  });
  const tickLabel = (tick: { at: number; daily: boolean }): string =>
    tick.daily ? formatMonthDay(tick.at, text().locale) : formatTime(tick.at, text().locale);
  const nowX = $derived(now > start && now < end && now >= from && now <= to ? x(now) : null);
  // Where the light along the projections starts: the latest point.
  const lightFrom = $derived(
    Math.min(endX, Math.max(pad.left, ...lines.map((line) => (line.last ? x(line.last.at) : 0))))
  );

  // Dragging sideways: each move shifts the range by the time under the finger's travel.
  let dragX: number | null = null;
  const press = (event: PointerEvent): void => {
    if (!onpan || event.button !== 0) return;
    dragX = event.clientX;
    (event.currentTarget as Element).setPointerCapture(event.pointerId);
  };
  const drag = (event: PointerEvent): void => {
    if (!onpan || dragX === null) return;
    const svg = event.currentTarget as SVGSVGElement;
    const units = (event.clientX - dragX) * (width / svg.getBoundingClientRect().width);
    dragX = event.clientX;
    if (units !== 0) onpan((-units / plotWidth) * span);
  };
  const release = (): void => {
    dragX = null;
  };
</script>

<div class={["flex flex-col gap-1", className]} bind:clientWidth={measured}>
  <svg
    use:pauseOffscreen
    viewBox="0 0 {width} {height}"
    class={["w-full", onpan && "cursor-grab touch-pan-y select-none active:cursor-grabbing"]}
    onpointerdown={press}
    onpointermove={drag}
    onpointerup={release}
    onpointercancel={release}
    role="img"
    aria-label={text().t("event.rank.chartLabel")}
  >
    {#each grid as value (value)}
      <line
        x1={pad.left}
        x2={width - pad.right}
        y1={y(value)}
        y2={y(value)}
        stroke="var(--line)"
        stroke-width="1"
      />
      <text
        x={pad.left - 6}
        y={y(value) + 4}
        text-anchor="end"
        class="fill-muted font-mono text-[11px]">{shortPoints(value, text().locale)}</text
      >
    {/each}
    <line
      x1={pad.left}
      x2={width - pad.right}
      y1={pad.top + plotHeight}
      y2={pad.top + plotHeight}
      stroke="var(--line2)"
    />
    {#each ticks as tick, index (tick.at)}
      {#if index % labelEvery === 0}
        <text
          x={x(tick.at)}
          y={height - 6}
          text-anchor="middle"
          class="fill-muted font-mono text-[11px]">{tickLabel(tick)}</text
        >
      {/if}
    {/each}
    <defs>
      <!-- The plot, and the line labels to its right. -->
      <clipPath id="{id}-plot">
        <rect x={pad.left} y="0" width={width - pad.left} {height} />
      </clipPath>
    </defs>
    {#if live}
      <defs>
        <clipPath id="{id}-draw">
          <rect class="chart-draw" x="0" y="0" {width} {height} />
        </clipPath>
        <linearGradient id="{id}-glow">
          <stop offset="0" stop-color="white" stop-opacity="0" />
          <stop offset="0.5" stop-color="white" />
          <stop offset="1" stop-color="white" stop-opacity="0" />
        </linearGradient>
        <mask id="{id}-light" maskUnits="userSpaceOnUse" x="0" y="0" {width} {height}>
          <rect
            class="chart-light"
            x={lightFrom - 60}
            y="0"
            width="60"
            {height}
            fill="url(#{id}-glow)"
            style:--light-run={`${endX - lightFrom + 60}px`}
          />
        </mask>
      </defs>
    {/if}
    <g clip-path="url(#{id}-plot)">
      {#each dashed as line (line.rank)}
        <polyline
          points={line.path}
          fill="none"
          stroke="var(--hi)"
          stroke-opacity={line.opacity}
          stroke-width="1.5"
          stroke-dasharray="4 4"
        />
      {/each}
      {#if live && dashed.length > 0}
        <g class="chart-lit" mask="url(#{id}-light)">
          {#each dashed as line (line.rank)}
            <polyline
              points={line.path}
              fill="none"
              stroke="var(--hi)"
              stroke-width="3"
              stroke-dasharray="4 4"
            />
          {/each}
        </g>
      {/if}
      {#each brackets as range (range.rank)}
        <path
          d={range.path}
          fill="none"
          stroke="var(--hi)"
          stroke-opacity={range.opacity}
          stroke-width="1.5"
        />
      {/each}
      <g clip-path={live ? `url(#${id}-draw)` : undefined}>
        {#each lines as line (line.rank)}
          <polyline
            points={line.path}
            fill="none"
            stroke="var(--hi)"
            stroke-opacity={line.opacity}
            stroke-width="2"
            stroke-linejoin="round"
          />
          {#if line.last}
            {#if live}
              <g
                transform="translate({x(line.last.at).toFixed(1)} {y(line.last.score).toFixed(1)})"
              >
                <circle r="2.5" fill="var(--hi)" />
                <circle
                  class="chart-pulse"
                  r="2.5"
                  fill="none"
                  stroke="var(--hi)"
                  stroke-width="1.5"
                />
              </g>
            {/if}
          {/if}
        {/each}
      </g>
    </g>
    {#each lines as line (line.rank)}
      {@const labelAt = labelY.get(line.rank)}
      {#if labelAt !== undefined}
        <text x={endX + LABEL_INSET} y={labelAt} class="fill-fg font-mono text-[11px] font-bold"
          >T{line.rank}</text
        >
      {/if}
    {/each}
    {#if nowX !== null}
      <line
        x1={nowX}
        x2={nowX}
        y1={pad.top}
        y2={pad.top + plotHeight}
        stroke="var(--now)"
        stroke-width="2"
      />
      <text x={nowX + 4} y={pad.top + 10} class="fill-now font-mono text-[11px] font-bold"
        >{text().t("event.now")}</text
      >
    {/if}
  </svg>
  {#if dashed.length > 0}
    <p class="flex items-center gap-1.5 self-end px-1 text-[11px] text-muted">
      <svg class="h-2 w-5" viewBox="0 0 20 8" aria-hidden="true">
        <line
          x1="0"
          x2="20"
          y1="4"
          y2="4"
          stroke="var(--hi)"
          stroke-width="1.5"
          stroke-dasharray="4 4"
        />
      </svg>
      {text().t("event.rank.projection")}
    </p>
  {/if}
</div>
