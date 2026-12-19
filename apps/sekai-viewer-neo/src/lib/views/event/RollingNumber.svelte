<script lang="ts">
  // A live ranking number (DESIGN.md › Motion › Live effects): it rolls to each new value; at
  // once with the effect off.
  import { untrack } from "svelte";
  import { cubicOut } from "svelte/easing";
  import { Tween } from "svelte/motion";
  import { fxOn, motionScale } from "#lib/motion/motion-on.js";

  let { value, format }: { value: number; format: (value: number) => string } = $props();

  const shown = new Tween(
    untrack(() => value),
    { easing: cubicOut }
  );
  $effect(() => {
    void shown.set(value, { duration: fxOn("live") ? 900 * motionScale() : 0 });
  });
</script>

{format(Math.round(shown.current))}
