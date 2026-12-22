<script lang="ts" module>
  /** The loop of a note: twice LiveBar's 2.6 s. A note lands `LANDS` of the way into it. */
  export const LOOP = 5.2;
  const LANDS = 0.4;
  /** When the playhead pings (keyframes `live-head`), in seconds into the loop. */
  const PING = 0.728;
  const BEAT = LOOP / 8;

  /** The delay that makes a note land `beat` eighths of the loop after the playhead's ping. */
  export const landingDelay = (beat: number): number => {
    const start = (PING + beat * BEAT - LANDS * LOOP) % LOOP;
    return start > 0 ? start - LOOP : start;
  };
</script>

<script lang="ts">
  // Notes that fall onto a progress bar as onto the judgment line and burst there (DESIGN.md ›
  // Motion › Live effects). They land on the beat of the bar's loop; the accent one lands on the
  // playhead as it pings. Drawn inside the bar, behind the text above it.
  let {
    percent,
    height
  }: {
    /** Where the playhead is, 0 to 100. */
    percent: number;
    /** How far the notes fall, in px. */
    height: number;
  } = $props();

  // Fixed, so the server and the browser render the same notes. `lane` is a 48 px lane of the
  // page; `wide` the one from lg, where the bar is longer.
  const notes = [
    { lane: 5, wide: 7, beat: 2 },
    { lane: 2, wide: 3, beat: 3 },
    { lane: 4, wide: 8, beat: 5 },
    { lane: 1, wide: 5, beat: 6 }
  ];
</script>

<span
  class="pointer-events-none absolute inset-x-0 top-0 -z-10 [--bar-x:20px] lg:[--bar-x:24px]"
  style:--fall-h="{height}px"
  aria-hidden="true"
>
  {#each notes as note (note.beat)}
    <span
      class="absolute left-[calc(var(--lane)*48px+6px-var(--bar-x))] lg:left-[calc(var(--wide)*48px+6px-var(--bar-x))]"
      style:--lane={note.lane}
      style:--wide={note.wide}
      style:--delay="{landingDelay(note.beat)}s"
    >
      <span class="strike-note bg-brand-fg/30"></span>
      <span class="strike-hit text-brand-fg"></span>
    </span>
  {/each}
  <span class="absolute ml-[-18px]" style:left="{percent}%" style:--delay="{landingDelay(0)}s">
    <span class="strike-note bg-now/60"></span>
    <span class="strike-hit text-now"></span>
  </span>
</span>
