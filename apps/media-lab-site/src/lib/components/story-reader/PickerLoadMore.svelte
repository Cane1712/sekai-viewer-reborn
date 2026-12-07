<script lang="ts">
  import { browser } from "$app/env";
  import { focusRing } from "./picker-styles";

  /**
   * Load-more sentinel of the paginated pickers. Wheel down or an upward
   * swipe while the sentinel is in view loads the next page, matching the
   * content-site lists; clicking the sentinel loads explicitly (without the
   * visibility hint, which lags behind fast scrolls). Without a next page it
   * shows the end-of-list line once items are listed.
   */
  let {
    hasNext,
    hasItems,
    loadingMore,
    onloadmore,
    labels
  }: {
    hasNext: boolean;
    hasItems: boolean;
    loadingMore: boolean;
    onloadmore: () => void;
    labels: {
      loadMoreHint: string;
      loadMoreHintTouch: string;
      loadingMore: string;
      listEnd: string;
    };
  } = $props();

  let sentinel: HTMLButtonElement | null = $state(null);
  let hintVisible = $state(false);
  let lastTouchY: number | null = null;

  $effect(() => {
    if (!browser || !sentinel || !hasNext) return;
    const observer = new IntersectionObserver(
      (entries) => {
        hintVisible = entries.some((entry) => entry.isIntersecting);
      },
      { threshold: 0.96 }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  });

  $effect(() => {
    if (!browser || !hasNext) return;
    const triggerLoadMore = (): void => {
      if (!hintVisible) return;
      onloadmore();
    };
    const handleWheel = (event: WheelEvent): void => {
      if (event.deltaY > 0) triggerLoadMore();
    };
    const handleTouchStart = (event: TouchEvent): void => {
      lastTouchY = event.touches[0]?.clientY ?? null;
    };
    const handleTouchMove = (event: TouchEvent): void => {
      const nextY = event.touches[0]?.clientY ?? null;
      if (lastTouchY === null || nextY === null) {
        lastTouchY = nextY;
        return;
      }
      if (lastTouchY - nextY > 12) triggerLoadMore();
      lastTouchY = nextY;
    };
    const handleTouchEnd = (): void => {
      lastTouchY = null;
    };
    window.addEventListener("wheel", handleWheel, { passive: true });
    window.addEventListener("touchstart", handleTouchStart, { passive: true });
    window.addEventListener("touchmove", handleTouchMove, { passive: true });
    window.addEventListener("touchend", handleTouchEnd, { passive: true });
    return () => {
      window.removeEventListener("wheel", handleWheel);
      window.removeEventListener("touchstart", handleTouchStart);
      window.removeEventListener("touchmove", handleTouchMove);
      window.removeEventListener("touchend", handleTouchEnd);
    };
  });
</script>

{#if hasNext}
  <div class="flex justify-center">
    <button
      type="button"
      bind:this={sentinel}
      class={`inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-dashed border-(--archive-border-default) px-5 text-sm text-(--archive-text-muted) transition-colors duration-150 hover:border-primary/50 hover:text-(--archive-text-strong) motion-reduce:transition-none ${focusRing}`}
      onclick={onloadmore}
    >
      {#if loadingMore}
        <span class="loading loading-spinner loading-sm" aria-hidden="true"></span>
        <span>{labels.loadingMore}</span>
      {:else}
        <span class="hidden sm:inline">{labels.loadMoreHint}</span>
        <span class="sm:hidden">{labels.loadMoreHintTouch}</span>
      {/if}
    </button>
  </div>
{:else if hasItems}
  <p class="py-2 text-center text-sm text-(--archive-text-muted)">{labels.listEnd}</p>
{/if}
