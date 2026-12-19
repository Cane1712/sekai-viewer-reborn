<script lang="ts">
  // A titled block with the teal tick (DESIGN.md › Shape).
  import type { Snippet } from "svelte";

  let {
    title,
    meta,
    badge,
    action,
    children,
    class: className = ""
  }: {
    title: string;
    meta?: string;
    /** Shown right after the title, such as a live mark. */
    badge?: Snippet;
    action?: Snippet;
    children: Snippet;
    class?: string;
  } = $props();
  const id = $props.id();
</script>

<section class={["flex flex-col gap-2", className]} aria-labelledby={id}>
  <div class="flex min-h-8 items-center gap-2">
    {#if badge}
      <div class="flex min-w-0 flex-1 items-center gap-2">
        <h3 {id} class="tick-heading min-w-0 truncate text-[15px] font-black">{title}</h3>
        {@render badge()}
      </div>
    {:else}
      <h3 {id} class="tick-heading min-w-0 flex-1 truncate text-[15px] font-black">{title}</h3>
    {/if}
    {#if meta}<span class="shrink-0 font-mono text-xs text-muted">{meta}</span>{/if}
    {#if action}{@render action()}{/if}
  </div>
  {@render children()}
</section>
