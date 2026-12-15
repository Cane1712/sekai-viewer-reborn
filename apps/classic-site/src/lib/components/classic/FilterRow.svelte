<!-- `labelSpan={2}` widens the caption (card "special cut-in"); `align="start"` tops it for rows
     that wrap. -->
<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    label: string;
    /** Set when the options are a group that should be named by the caption. */
    labelId?: string;
    labelSpan?: 1 | 2;
    align?: "center" | "start";
    children: Snippet;
  };

  let { label, labelId, labelSpan = 1, align = "center", children }: Props = $props();
</script>

<!-- The caption column is one twelfth, but never narrower than its longest word: a long
     caption ("Attribute") widens it rather than running into the options. -->
<div
  class={[
    "grid grid-cols-12 gap-2 md:grid-cols-[minmax(min-content,1fr)_repeat(11,minmax(0,1fr))]",
    align === "center" ? "items-center" : "items-start"
  ]}
>
  <div
    class={[
      "col-span-12",
      labelSpan === 2 ? "md:col-span-2" : "md:col-span-1",
      align === "start" && "md:pt-[0.375em]"
    ]}
  >
    <span id={labelId} class="cv-body1 block md:text-right">{label}</span>
  </div>
  <div class={["col-span-12 min-w-0", labelSpan === 2 ? "md:col-span-10" : "md:col-span-11"]}>
    {@render children()}
  </div>
</div>
