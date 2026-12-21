<script lang="ts">
  // The one empty state (DESIGN.md › Shape): a muted line in a box. Plain when a list has
  // nothing to show or failed to load; `dashed` (with the note lanes) when there is nothing
  // here yet, or the part does not apply.
  import type { Snippet } from "svelte";
  import type { HTMLAttributes } from "svelte/elements";

  let {
    dashed = false,
    class: className,
    children,
    ...rest
  }: { dashed?: boolean; children: Snippet } & HTMLAttributes<HTMLParagraphElement> = $props();
</script>

<p
  {...rest}
  class={[
    "bg-surf px-4 py-6 text-sm text-muted",
    dashed ? "lanes border border-dashed border-line2" : "border border-line",
    className
  ]}
>
  {@render children()}
</p>
