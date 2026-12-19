<script lang="ts">
  // The playfield hero: lanes, a judgment line and a tint of `color`. `fill` paints it in the
  // color instead (a character's banner), toned like the theme's hero with readable text in
  // both modes (`derivePalette`).
  import type { Snippet } from "svelte";
  import { derivePalette } from "#lib/theme/palette.js";

  let {
    color,
    fill = false,
    children,
    class: className = ""
  }: { color?: string; fill?: boolean; children: Snippet; class?: string } = $props();

  const palette = $derived(color && fill ? derivePalette(color) : null);
</script>

<div
  class={[
    "lanes relative overflow-hidden border border-line bg-surf",
    palette && "filled",
    className
  ]}
  style:background-color={color && !palette
    ? `color-mix(in srgb, ${color} 16%, var(--surf))`
    : undefined}
  style:--fill-light={palette?.light.hero}
  style:--fill-dark={palette?.dark.hero}
  style:--ink-light={palette?.light["brand-fg"]}
  style:--ink-dark={palette?.dark["brand-fg"]}
>
  <span class="judge absolute inset-x-0 bottom-6 h-px bg-hi/50" aria-hidden="true"></span>
  <div class="relative">{@render children()}</div>
</div>

<style>
  .filled {
    --ink: var(--ink-light);
    background-color: var(--fill-light);
    border-color: transparent;
    color: var(--ink);
    --muted: color-mix(in srgb, var(--ink) 72%, transparent);
  }

  /* On a fill in the page's own accent, the line is drawn in the banner's ink. */
  .filled .judge {
    background-color: color-mix(in srgb, var(--ink) 25%, transparent);
  }

  /* Buttons and chips keep their own surface, so they keep the page's text. */
  .filled :global(.bg-surf) {
    color: var(--fg);
  }

  :global(.dark) .filled {
    --ink: var(--ink-dark);
    background-color: var(--fill-dark);
  }
</style>
