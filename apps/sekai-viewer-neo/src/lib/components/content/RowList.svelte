<script lang="ts">
  // The one row list (DESIGN.md › Shape): surface rows split by 1 px `line` gaps in a `line`
  // border. `cols` sets the columns (one by default); `as` the element (`ul`, `ol`, `div`, `dl`).
  // Rows take `rowClass()` (`row.ts`) or their own layout on `bg-surf`.
  import type { Snippet } from "svelte";
  import type { ClassValue, HTMLAttributes } from "svelte/elements";

  let {
    as = "ul",
    cols = "grid-cols-1",
    class: className,
    children,
    ...rest
  }: {
    as?: "ul" | "ol" | "div" | "dl";
    /** Grid columns, such as "grid-cols-1 lg:grid-cols-2". */
    cols?: string;
    class?: ClassValue;
    children: Snippet;
  } & Omit<HTMLAttributes<HTMLElement>, "class" | "children"> = $props();
</script>

<svelte:element
  this={as}
  {...rest}
  class={["grid gap-px border border-line bg-line", cols, className]}
>
  {@render children()}
</svelte:element>
