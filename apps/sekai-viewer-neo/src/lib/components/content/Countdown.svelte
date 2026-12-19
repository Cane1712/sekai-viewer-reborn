<script lang="ts">
  // A countdown to `end` (DESIGN.md › Motion › Live effects). From a day left it ticks every
  // second with sliding digits; under 1 h a bar drains over the last hour, and in the last
  // minute the seconds grow. Its size never pulses. `message` wraps the clock, such as
  // "{clock} left".
  import { onMount } from "svelte";
  import { fly } from "svelte/transition";
  import { remaining } from "#lib/format.js";
  import { fxOn, motionScale } from "#lib/motion/motion-on.js";
  import { pauseOffscreen } from "#lib/motion/pause-offscreen.js";
  import { clockWithSeconds, lastHourFraction, showsSeconds, urgencyLevel } from "./countdown.js";

  let {
    end,
    now: initial,
    message,
    bar = false,
    class: className = ""
  }: {
    end: number;
    /** The parent's time, until this one ticks by itself once mounted. */
    now: number;
    message: (days: number, clock: string) => string;
    /** Whether to draw the last hour's bar under it. */
    bar?: boolean;
    class?: string;
  } = $props();

  // Its own clock, on the second.
  let ticking = $state<number | null>(null);
  onMount(() => {
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      ticking = Date.now();
      timer = setTimeout(tick, 1000 - (ticking % 1000) + 5);
    };
    tick();
    return () => clearTimeout(timer);
  });
  const now = $derived(ticking ?? initial);
  const left = $derived(Math.max(0, end - now));
  const level = $derived(urgencyLevel(left));
  const seconds = $derived(showsSeconds(left));
  const clock = $derived(seconds ? clockWithSeconds(left) : remaining(end, now).clock);
  const days = $derived(seconds ? 0 : remaining(end, now).days);
  // The message around the clock, so the clock's digits can be drawn one by one.
  const parts = $derived(message(days, "\u0000").split("\u0000"));
  const lastMinute = $derived(seconds && left < 60_000);
  const slide = (node: Element) =>
    fly(node, { y: -8, duration: fxOn("live") ? 220 * motionScale() : 0, opacity: 0 });
</script>

<span use:pauseOffscreen class={["countdown inline-flex flex-col", className]}>
  <span class="inline-block"
    >{parts[0]}<span class="relative inline-block tabular-nums"
      >{#each clock.split("") as char, index (index)}<span
          class={[
            "inline-block",
            lastMinute && index >= clock.length - 2 && "text-[1.5em] leading-none"
          ]}
          >{#key char}<span class="inline-block" in:slide>{char}</span>{/key}</span
        >{/each}</span
    >{parts[1] ?? ""}</span
  >
  {#if bar && level >= 2}
    <span class="mt-1 block h-1 w-full bg-current/20" aria-hidden="true">
      <span
        class="block h-full origin-left bg-current"
        style:transform={`scaleX(${lastHourFraction(left)})`}
      ></span>
    </span>
  {/if}
</span>
