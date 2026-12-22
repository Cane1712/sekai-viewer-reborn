<script lang="ts">
  // The progress of something running now (DESIGN.md › Motion › Live effects): the part gone is
  // filled up to a playhead in the accent; a light runs along it and the playhead pings as the
  // light arrives. Still, with the playhead, when Live effects are off.
  import { pauseOffscreen } from "#lib/motion/pause-offscreen.js";
  import StrikeNotes from "./StrikeNotes.svelte";

  let {
    fraction,
    label,
    delay = 0,
    class: className = "h-1.5 bg-brand-fg/25",
    fill = "bg-brand-fg",
    head = "size-2.5",
    fall = null
  }: {
    /** 0 to 1. */
    fraction: number;
    /** Names the bar for assistive technology; without one it is decoration. */
    label?: string;
    /** Seconds into the loop it starts, so bars side by side do not run in step. */
    delay?: number;
    /** The track: its height and color. */
    class?: string;
    fill?: string;
    head?: string;
    /** Notes fall this many px onto the bar as onto the judgment line; needs `delay` 0. */
    fall?: number | null;
  } = $props();

  const percent = $derived(Math.min(1, Math.max(0, fraction)) * 100);
  const aria = $derived(
    label
      ? {
          role: "progressbar" as const,
          "aria-label": label,
          "aria-valuemin": 0,
          "aria-valuemax": 100,
          "aria-valuenow": Math.round(percent)
        }
      : { "aria-hidden": true as const }
  );
</script>

<div
  use:pauseOffscreen
  {...aria}
  class={["pointer-events-none relative", className]}
  style:--live-delay="-{delay}s"
>
  <span class={["absolute inset-y-0 left-0 overflow-hidden", fill]} style:width="{percent}%">
    <span class="live-run absolute inset-0"></span>
  </span>
  {#if fall !== null}
    <StrikeNotes {percent} height={fall} />
  {/if}
  <span class="absolute top-1/2" style:left="{percent}%">
    <span class={["live-dot live-head absolute -translate-1/2 rotate-45 bg-now", head]}></span>
  </span>
</div>
