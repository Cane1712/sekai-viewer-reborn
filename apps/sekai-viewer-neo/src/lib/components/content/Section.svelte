<script lang="ts">
  // A titled block with the teal tick (DESIGN.md › Shape).
  import type { Snippet } from "svelte";
  import type { ClassValue, HTMLAttributes } from "svelte/elements";

  let {
    title,
    meta,
    badge,
    action,
    children,
    level = 3,
    wrap = false,
    class: className,
    ...rest
  }: {
    title: string;
    meta?: string;
    /** Shown right after the title, such as a live mark. */
    badge?: Snippet;
    action?: Snippet;
    children: Snippet;
    /** The heading's level: 3 inside a page or a tab, 2 for a block above a page's tabs. */
    level?: 2 | 3;
    /** Shows a long title in full, for one that is a sentence. */
    wrap?: boolean;
    class?: ClassValue;
  } & Omit<HTMLAttributes<HTMLElement>, "title" | "class" | "children"> = $props();
  const id = $props.id();
</script>

<section {...rest} class={["flex flex-col gap-2", className]} aria-labelledby={id}>
  <div class="flex min-h-8 items-center gap-2">
    {#if badge}
      <div class="flex min-w-0 flex-1 items-center gap-2">
        <svelte:element
          this={`h${level}`}
          {id}
          class="tick-heading min-w-0 truncate text-[15px] font-black">{title}</svelte:element
        >
        {@render badge()}
      </div>
    {:else}
      <svelte:element
        this={`h${level}`}
        {id}
        class={[
          "tick-heading min-w-0 flex-1 text-[15px] font-black",
          wrap ? "indent-[-15px] pl-[15px] wrap-break-word" : "truncate"
        ]}>{title}</svelte:element
      >
    {/if}
    {#if meta}<span class="shrink-0 font-mono text-xs text-muted">{meta}</span>{/if}
    {#if action}{@render action()}{/if}
  </div>
  {@render children()}
</section>
