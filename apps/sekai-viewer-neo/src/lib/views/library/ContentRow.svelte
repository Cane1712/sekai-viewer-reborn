<script lang="ts">
  // A dense list row that opens its content as a layer: an image, a title, a meta line and a
  // value on the right (a date, a level). `details` can stand in for the meta line (icons). A badge (On air) follows the title; on phones it sits
  // above the value instead, so the title keeps its width.
  import type { Snippet } from "svelte";
  import LayerLink from "../LayerLink.svelte";

  let {
    href,
    title,
    meta,
    value,
    tick,
    thumb,
    details,
    badge,
    end
  }: {
    href: string;
    title: string;
    meta?: string;
    value?: string;
    /** A unit or character color, drawn as a 6 px tick. */
    tick?: string | null;
    thumb?: Snippet;
    /** In place of the meta line: icons and short facts on one line. */
    details?: Snippet;
    badge?: Snippet;
    /** In place of the value: something richer than text (a song's level tiles). */
    end?: Snippet;
  } = $props();
</script>

<LayerLink
  {href}
  class="relative flex min-h-16 items-center gap-3 bg-surf py-2 pr-3 pl-4 hover:text-hi"
>
  {#if tick}<span class="absolute inset-y-2 left-0 w-1.5" style:background={tick} aria-hidden="true"
    ></span>{/if}
  {#if thumb}{@render thumb()}{/if}
  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
    <span class="flex min-w-0 items-center gap-2">
      <span class="truncate font-bold">{title}</span>
      {#if badge}<span class="hidden sm:contents">{@render badge()}</span>{/if}
    </span>
    {#if details}<span class="flex min-w-0 items-center gap-1.5 text-xs text-muted"
        >{@render details()}</span
      >{:else if meta}<span class="truncate text-xs text-muted">{meta}</span>{/if}
  </span>
  {#if value || badge || end}
    <span class="flex shrink-0 flex-col items-end gap-1">
      {#if badge}<span class="contents sm:hidden">{@render badge()}</span>{/if}
      {#if end}{@render end()}{:else if value}<span class="font-mono text-xs text-muted"
          >{value}</span
        >{/if}
    </span>
  {/if}
</LayerLink>
