<script lang="ts">
  // Slanted warning stripes sliding behind an event's countdown in its last hour, faster in the
  // last 10 minutes (DESIGN.md › Motion › Live effects). Place it first in a positioned parent;
  // the stripes take the parent's text color.
  import { pauseOffscreen } from "#lib/motion/pause-offscreen.js";
  import { urgencyLevel } from "./countdown.js";

  let { end, now, class: className = "" }: { end: number; now: number; class?: string } = $props();
  const level = $derived(urgencyLevel(end - now));
</script>

{#if level >= 2}
  <div
    use:pauseOffscreen
    class={["urgency-stripes pointer-events-none absolute overflow-hidden", className]}
    data-urgency={level}
    aria-hidden="true"
  >
    <span class="urgency-stripes-band"></span>
  </div>
{/if}
