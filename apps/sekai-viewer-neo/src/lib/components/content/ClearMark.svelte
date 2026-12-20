<script lang="ts">
  // A song difficulty's clear mark, tapped to go none → Clear → FC → AP → none (DESIGN.md ›
  // Local data). The difficulty's name goes in `label`.
  import type { ClearMark } from "#lib/local/local-data.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";

  let {
    mark,
    label,
    onclick,
    class: className = ""
  }: {
    mark: ClearMark | null;
    /** What the mark is for, such as "Master 31". */
    label: string;
    onclick: () => void;
    class?: string;
  } = $props();
  const text = useText();

  // Unmarked shows a faint C: the first tap makes it Clear.
  const shown = $derived(mark === null ? "C" : (["C", "FC", "AP"] as const)[mark - 1]);
  const name = $derived(text().t(mark === null ? "song.clear.none" : `song.clear.mark${mark}`));
</script>

<button
  type="button"
  class={[
    "press flex min-h-11 min-w-11 items-center justify-center font-display text-sm font-black font-stretch-75%",
    mark === null && "border border-dashed border-line2 text-muted/50",
    mark === 1 && "bg-surf text-fg ring-2 ring-line2 ring-inset",
    mark === 2 && "bg-brand text-brand-fg",
    mark === 3 && "bg-ap text-ap-fg",
    className
  ]}
  aria-label={text().f("song.clear.label", { what: label, mark: name })}
  use:hit
  {onclick}
>
  {shown}
</button>
