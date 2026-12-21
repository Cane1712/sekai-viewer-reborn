<script lang="ts">
  // Event › Ranking › Compare: one rank's cutoff in several events on a shared axis, time since
  // each event's start or time left to its end. This event is the solid `hi` line; each compared
  // event a thinner ink line with its own dash and its letter at its end. While this event runs,
  // the NOW line marks how far it has come. It draws at its own width, one unit a pixel, like
  // the ranking chart.
  import type { RankingPoint } from "@platform/sekai-domain";
  import { useText } from "#lib/i18n/context.js";
  import { shortPoints } from "./event-data.js";
  import { compareTicks, COMPARE_DAY_MS, type CompareMode } from "./compare-data.js";
  import { scoreGrid } from "./ranking-data.js";

  export type CompareLine = {
    readonly id: number;
    /** The compared event's letter; none for this event. */
    readonly letter: string | null;
    /** `stroke-dasharray`; none for this event. */
    readonly dash: string | null;
    readonly points: readonly RankingPoint[];
  };

  let {
    lines,
    from,
    to,
    mode,
    nowAt = null,
    class: className = ""
  }: {
    /** This event's line first. */
    lines: readonly CompareLine[];
    from: number;
    to: number;
    mode: CompareMode;
    /** Where this event is now on the axis, while it runs. */
    nowAt?: number | null;
    class?: string;
  } = $props();
  const text = useText();

  let measured = $state(0);
  const width = $derived(Math.max(240, measured || 600));
  const height = 240;
  const pad = { left: 56, right: 20, top: 12, bottom: 24 };
  const plotWidth = $derived(width - pad.left - pad.right);
  const plotHeight = height - pad.top - pad.bottom;
  /** The least room between two day labels (px). */
  const LABEL_GAP = 36;

  const span = $derived(Math.max(1, to - from));
  const top = $derived(
    Math.max(1, ...lines.flatMap((line) => line.points.map((point) => point.score))) * 1.05
  );
  const x = (at: number): number => pad.left + ((at - from) / span) * plotWidth;
  const y = (score: number): number => pad.top + plotHeight - (score / top) * plotHeight;
  const path = (points: readonly RankingPoint[]): string =>
    points.map((point) => `${x(point.at).toFixed(1)},${y(point.score).toFixed(1)}`).join(" ");

  const drawn = $derived(
    lines.map((line) => ({ ...line, path: path(line.points), last: line.points.at(-1) }))
  );
  // Draw compared events under this event's line.
  const behind = $derived(drawn.slice(1).reverse());
  const base = $derived(drawn[0]);

  const grid = $derived(scoreGrid(top / 1.05));
  const ticks = $derived(compareTicks({ from, to }, mode));
  const labelEvery = $derived(
    Math.max(1, Math.ceil(LABEL_GAP / ((COMPARE_DAY_MS / span) * plotWidth)))
  );
  const tickLabel = (day: number): string => {
    if (mode === "start") return text().f("event.compare.dayTick", { day });
    if (day === 0) return text().t("event.compare.endTick");
    return text().f("event.compare.leftTick", { days: day });
  };
  /** Every `labelEvery` days gets its label, counted from day 1, or back from the end. */
  const labeled = (day: number): boolean => (mode === "start" ? day - 1 : day) % labelEvery === 0;
  // The letters at the lines' ends, pushed apart so lines that end close keep readable marks.
  const LABEL_STEP = 12;
  const letterY = $derived.by(() => {
    const placed = behind
      .filter((line) => line.last && line.letter)
      .map((line) => ({ id: line.id, y: y(line.last?.score ?? 0) + 4 }))
      .sort((a, b) => a.y - b.y);
    for (let i = 1; i < placed.length; i += 1)
      placed[i].y = Math.max(placed[i].y, placed[i - 1].y + LABEL_STEP);
    return new Map(placed.map((label) => [label.id, label.y]));
  });
  const nowX = $derived(nowAt !== null && nowAt >= from && nowAt <= to ? x(nowAt) : null);
</script>

<div class={["flex flex-col gap-1", className]} bind:clientWidth={measured}>
  <svg
    viewBox="0 0 {width} {height}"
    class="w-full"
    role="img"
    aria-label={text().t("event.compare.chartLabel")}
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
    {#each ticks as tick (tick.at)}
      {#if labeled(tick.day)}
        <text
          x={x(tick.at)}
          y={height - 6}
          text-anchor={tick.at === to ? "end" : tick.at === from ? "start" : "middle"}
          class="fill-muted font-mono text-[11px]">{tickLabel(tick.day)}</text
        >
      {/if}
    {/each}
    {#each behind as line (line.id)}
      <polyline
        points={line.path}
        fill="none"
        stroke="var(--fg)"
        stroke-opacity="0.6"
        stroke-width="1.5"
        stroke-dasharray={line.dash ?? undefined}
        stroke-linejoin="round"
      />
      {#if line.last && line.letter}
        <text
          x={Math.min(x(line.last.at) + 4, width - 10)}
          y={letterY.get(line.id) ?? y(line.last.score) + 4}
          class="fill-fg font-mono text-[11px] font-bold">{line.letter}</text
        >
      {/if}
    {/each}
    {#if base}
      <polyline
        points={base.path}
        fill="none"
        stroke="var(--hi)"
        stroke-width="2.5"
        stroke-linejoin="round"
      />
      {#if base.last && nowX !== null}
        <circle cx={x(base.last.at)} cy={y(base.last.score)} r="3" fill="var(--hi)" />
      {/if}
    {/if}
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
</div>
