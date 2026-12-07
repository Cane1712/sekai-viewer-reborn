<script lang="ts">
  import type { Snippet } from "svelte";
  import { focusRing } from "./picker-styles";

  /**
   * Picker page head: a breadcrumb eyebrow ("Story Reader", optionally a
   * link back to the list and the current entry), the page heading, a muted
   * meta line, and an optional trailing control such as the search field.
   */
  let {
    eyebrow,
    breadcrumbLabel,
    title,
    meta,
    back,
    current,
    children
  }: {
    eyebrow: string;
    breadcrumbLabel: string;
    title?: string;
    meta?: string;
    back?: { label: string; onclick: () => void };
    current?: string;
    children?: Snippet;
  } = $props();
</script>

<header class="flex flex-wrap items-end justify-between gap-4">
  <div class="min-w-0">
    <nav aria-label={breadcrumbLabel}>
      <ol class="flex flex-wrap items-center gap-x-1.5 text-sm text-(--archive-text-muted)">
        <li>{eyebrow}</li>
        {#if back}
          <li class="flex items-center gap-1.5">
            <span aria-hidden="true">/</span>
            <button
              type="button"
              class={`inline-flex min-h-11 items-center font-semibold text-(--archive-text-default) hover:text-primary hover:underline ${focusRing}`}
              onclick={back.onclick}>{back.label}</button
            >
          </li>
        {/if}
        {#if current}
          <li class="flex min-w-0 items-center gap-1.5">
            <span aria-hidden="true">/</span>
            <span aria-current="page" class="min-w-0 truncate">{current}</span>
          </li>
        {/if}
      </ol>
    </nav>
    {#if title}
      <h1 class="text-3xl font-bold tracking-tight text-(--archive-text-strong)">{title}</h1>
    {/if}
    {#if meta}
      <p class="mt-1 text-sm text-(--archive-text-muted) tabular-nums">{meta}</p>
    {/if}
  </div>
  {@render children?.()}
</header>
