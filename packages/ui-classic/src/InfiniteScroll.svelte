<!-- Sentinel for infinite lists: calls `onload` when it nears the viewport while `hasMore`. -->
<script lang="ts">
  import { untrack, type Snippet } from "svelte";

  type Props = {
    /** Loads the next page; the sentinel waits for the returned promise before asking again. */
    onload: () => void | Promise<void>;
    hasMore: boolean;
    /** Set while a page is loading outside `onload`'s promise, to suppress requests. */
    loading?: boolean;
    /** How far below the viewport loading starts (IntersectionObserver rootMargin). */
    rootMargin?: string;
    /** Shown while a page loads, e.g. a `cv-circular-progress` or skeleton cards. */
    loader?: Snippet;
    /** Shown once there is nothing more to load. */
    end?: Snippet;
    /**
     * Called when `onload` rejects. Automatic loading then pauses until the sentinel leaves the
     * view and comes back, or the `failed` snippet calls its `retry`.
     */
    onerror?: (error: unknown) => void;
    /** Shown after a failed load, with a function that loads again. */
    failed?: Snippet<[retry: () => void]>;
  };

  let {
    onload,
    hasMore,
    loading = false,
    rootMargin = "600px 0px",
    loader,
    end,
    onerror,
    failed
  }: Props = $props();

  let sentinel = $state<HTMLElement | null>(null);
  let pending = $state(false);
  let failure = $state(false);
  let disposed = false;
  let observer: IntersectionObserver | null = null;

  // Observing the sentinel again makes the observer report on it afresh once the new rows are
  // laid out; its callback then decides whether to load more. A short page leaves the sentinel in
  // view, so loading continues until it leaves or the list ends.
  const recheck = (): void => {
    if (!observer || !sentinel) return;
    observer.unobserve(sentinel);
    observer.observe(sentinel);
  };

  const request = async (): Promise<void> => {
    if (disposed || pending || failure || loading || !hasMore) return;
    pending = true;
    try {
      await onload();
    } catch (error) {
      failure = true;
      if (!disposed) onerror?.(error);
      return;
    } finally {
      pending = false;
    }
    if (!disposed) recheck();
  };

  const retry = (): void => {
    failure = false;
    void request();
  };

  $effect(() => () => {
    disposed = true;
  });

  $effect(() => {
    if (!sentinel || typeof IntersectionObserver === "undefined") return;
    const current = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void request();
        else failure = false;
      },
      { rootMargin }
    );
    current.observe(sentinel);
    observer = current;
    return () => {
      current.disconnect();
      observer = null;
    };
  });

  $effect(() => {
    // A parent-managed load finished or more became available: ask whether the sentinel is in view.
    if (!loading && hasMore) untrack(recheck);
  });
</script>

<div bind:this={sentinel} class="cv-infinite-scroll" aria-busy={pending || loading}>
  {#if (pending || loading) && loader}
    {@render loader()}
  {:else if failure && failed}
    {@render failed(retry)}
  {:else if !hasMore && end}
    {@render end()}
  {/if}
</div>
