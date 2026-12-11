<script lang="ts">
  import Icon from "@iconify/svelte";

  // Previous, "Page n of N", Next. A list whose pages have their own address passes
  // `hrefFor` and gets links; a list paged in place (Game news) passes `onPageChange`
  // and gets buttons. An unavailable step is a disabled button either way.
  let {
    page,
    totalPages,
    hasNext = false,
    hrefFor,
    onPageChange,
    class: className = "",
    labels
  }: {
    page: number;
    /** Null when the API does not say how many pages there are; `hasNext` decides Next then. */
    totalPages: number | null;
    hasNext?: boolean;
    hrefFor?: (page: number) => string;
    onPageChange?: (page: number) => void;
    class?: string;
    labels: {
      navigation: string;
      previous: string;
      next: string;
      /** "Page n of N", or "Page n" when the total is unknown. */
      position: (page: number, totalPages: number | null) => string;
    };
  } = $props();

  const hasPrevious = $derived(page > 1);
  // Past the end (an old link, or a list that shrank), Previous leads to the last real page.
  const previousPage = $derived(totalPages !== null && page > totalPages ? totalPages : page - 1);
  const hasFollowing = $derived(totalPages === null ? hasNext : page < totalPages);
</script>

{#snippet stepContent(direction: "previous" | "next")}
  {#if direction === "previous"}
    <Icon
      icon="mdi:chevron-left"
      class="size-5 rtl:-scale-x-100"
      aria-hidden="true"
    />{labels.previous}
  {:else}
    {labels.next}<Icon
      icon="mdi:chevron-right"
      class="size-5 rtl:-scale-x-100"
      aria-hidden="true"
    />
  {/if}
{/snippet}

{#snippet step(direction: "previous" | "next", enabled: boolean, target: number)}
  {#if enabled && hrefFor}
    <a class="btn min-h-11" href={hrefFor(target)} rel={direction === "previous" ? "prev" : "next"}
      >{@render stepContent(direction)}</a
    >
  {:else}
    <button
      type="button"
      class="btn min-h-11"
      disabled={!enabled}
      onclick={() => onPageChange?.(target)}>{@render stepContent(direction)}</button
    >
  {/if}
{/snippet}

<nav class={`flex items-center justify-center gap-3 ${className}`} aria-label={labels.navigation}>
  {@render step("previous", hasPrevious, previousPage)}
  <span class="text-sm text-(--archive-text-muted) tabular-nums"
    >{labels.position(page, totalPages)}</span
  >
  {@render step("next", hasFollowing, page + 1)}
</nav>
