<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title,
    count = null,
    children
  }: {
    title: string;
    /** A muted count beside the title, such as the number of items in the panel. */
    count?: string | null;
    children: Snippet;
  } = $props();

  const titleId = $props.id();
</script>

<section class="card content-card-shell shadow-sm" aria-labelledby={titleId}>
  <div class="card-body gap-4 p-4 sm:p-5">
    <h2
      id={titleId}
      class="flex flex-wrap items-baseline gap-x-2 text-base font-bold text-(--archive-text-strong)"
    >
      {title}
      {#if count}
        <span class="text-sm font-medium text-(--archive-text-muted) tabular-nums">{count}</span>
      {/if}
    </h2>
    {@render children()}
  </div>
</section>
