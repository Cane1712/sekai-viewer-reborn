<script lang="ts">
  // The chance of at least one pick-up against the number of pulls (0–300): the chosen target
  // solid, the other dashed, a mark at the chosen count and a line where the exchange is reached.
  import { rarityColor } from "./gacha-labels.js";

  let {
    selected,
    other,
    pulls,
    exchangeAt,
    label,
    legend
  }: {
    selected: (pulls: number) => number;
    other: ((pulls: number) => number) | null;
    pulls: number;
    exchangeAt: number | null;
    label: string;
    /** Names of the solid and dashed curves, and of the exchange line. */
    legend: { selected: string; other: string | null; exchange: string | null };
  } = $props();

  const MAX = 300;
  const left = 36;
  const right = 350;
  const top = 12;
  const bottom = 166;
  const x = (count: number): number => left + ((right - left) * count) / MAX;
  const y = (chance: number): number => bottom - (bottom - top) * chance;
  const path = (chanceAt: (pulls: number) => number): string =>
    Array.from({ length: MAX / 5 + 1 }, (_, index) => index * 5)
      .map(
        (count, index) =>
          `${index === 0 ? "M" : "L"}${x(count).toFixed(1)},${y(chanceAt(count)).toFixed(1)}`
      )
      .join(" ");

  const grid = [0, 0.25, 0.5, 0.75, 1];
  const ticks = [0, 100, 200, 300];
  const markY = $derived(y(selected(pulls)));
</script>

<div class="border border-line bg-bg px-3 pt-3 pb-2">
  <svg viewBox="0 0 360 190" class="block w-full" role="img" aria-label={label}>
    {#each grid as line (line)}
      <line x1={left} x2={right} y1={y(line)} y2={y(line)} class="stroke-line" stroke-width="1" />
      <text x={left - 6} y={y(line) + 3} text-anchor="end" class="fill-muted font-mono text-[10px]"
        >{line * 100}%</text
      >
    {/each}
    {#each ticks as tick (tick)}
      <text x={x(tick)} y="184" text-anchor="middle" class="fill-muted font-mono text-[10px]"
        >{tick}</text
      >
    {/each}
    {#if other}
      <path
        d={path(other)}
        fill="none"
        class="stroke-line2"
        stroke-width="2"
        stroke-dasharray="4 3"
      />
    {/if}
    <path d={path(selected)} fill="none" class="stroke-hi" stroke-width="3" />
    {#if exchangeAt !== null && exchangeAt <= MAX}
      <line
        x1={x(exchangeAt)}
        x2={x(exchangeAt)}
        y1={top}
        y2={bottom}
        stroke={rarityColor("rarity_4")}
        stroke-width="2"
      />
    {/if}
    <line
      x1={x(pulls)}
      x2={x(pulls)}
      y1={top}
      y2={bottom}
      class="stroke-fg"
      stroke-width="1.5"
      stroke-dasharray="3 3"
    />
    <circle cx={x(pulls)} cy={markY} r="5" class="fill-hi stroke-bg" stroke-width="2" />
  </svg>
  <ul class="flex flex-wrap gap-x-4 gap-y-1 pt-1 text-[11px] text-muted" aria-hidden="true">
    <li class="flex items-center gap-1.5">
      <span class="h-0.75 w-4 bg-hi"></span>{legend.selected}
    </li>
    {#if other && legend.other}
      <li class="flex items-center gap-1.5">
        <span class="w-4 border-t-2 border-dashed border-line2"></span>{legend.other}
      </li>
    {/if}
    {#if exchangeAt !== null && exchangeAt <= MAX && legend.exchange}
      <li class="flex items-center gap-1.5">
        <span class="h-3 w-0.5" style:background={rarityColor("rarity_4")}></span>{legend.exchange}
      </li>
    {/if}
  </ul>
</div>
