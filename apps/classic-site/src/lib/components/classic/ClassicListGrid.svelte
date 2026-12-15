<!-- The results of a list; spread a list controller's `gridProps` into it. -->
<script lang="ts" generics="T">
  import { InfiniteScroll, Pagination } from "@platform/ui-classic";
  import type { Snippet } from "svelte";
  import { gridColumnStyle, maxGridColumns, type GridSizeOptions } from "./grid-size.js";
  import type { ClassicLabels } from "./labels.js";
  import type { ClassicListMode } from "./list-mode.svelte.js";

  type Props = {
    items: readonly T[];
    key: (item: T) => string | number;
    /** `gridSize` for the current view mode. */
    columns?: GridSizeOptions;
    item: Snippet<[T, number]>;
    /** One skeleton item, as the list's view component renders without data. */
    placeholder: Snippet;
    status: "loading" | "error" | "ready";
    hasMore: boolean;
    loadingMore?: boolean;
    loadMoreError?: boolean;
    onloadmore: () => void | Promise<void>;
    onretry: () => void;
    mode: ClassicListMode;
    page?: number;
    pageCount?: number;
    /** Page links (`?page=n`) for the numbered pages. */
    hrefForPage?: (page: number) => string;
    labels: Pick<
      ClassicLabels,
      "loadError" | "loadMoreError" | "retry" | "empty" | "noMore" | "pagination"
    >;
    /** Text when the list is empty; defaults to the generic one. */
    emptyText?: string;
    empty?: Snippet;
    /** The results element, for list-return anchors. */
    root?: HTMLElement | null;
    id?: string;
    ariaLabel?: string;
    ariaLabelledby?: string;
  };

  let {
    items,
    key,
    columns,
    item,
    placeholder,
    status,
    hasMore,
    loadingMore = false,
    loadMoreError = false,
    onloadmore,
    onretry,
    mode,
    page = 1,
    pageCount = 1,
    hrefForPage,
    labels,
    emptyText,
    empty,
    root = $bindable(null),
    id,
    ariaLabel,
    ariaLabelledby
  }: Props = $props();

  const style = $derived(gridColumnStyle(columns));
  const perRow = $derived(maxGridColumns(columns));
  const placeholderRows = $derived(items.length > 0 ? 1 : 2);
  const showPlaceholders = $derived(
    status === "loading" || (mode === "infinite" && status === "ready" && hasMore && !loadMoreError)
  );
</script>

{#snippet placeholders()}
  <div
    class="list-grid list-placeholders"
    class:list-placeholders--after={items.length > 0}
    {style}
    style:--rows={placeholderRows}
    aria-hidden="true"
    data-testid="list-placeholders"
  >
    {#each Array.from({ length: perRow * placeholderRows }) as _, index (index)}
      <div>{@render placeholder()}</div>
    {/each}
  </div>
{/snippet}

<div bind:this={root} {id} aria-busy={status === "loading" || loadingMore}>
  {#if status === "error"}
    <div class="cv-alert cv-alert--error" role="alert">
      <div class="cv-alert__message">{labels.loadError}</div>
      <div class="cv-alert__action">
        <button type="button" class="cv-button cv-button--small" onclick={onretry}>
          {labels.retry}
        </button>
      </div>
    </div>
  {:else}
    {#if items.length > 0}
      <ul class="list-grid" {style} aria-label={ariaLabel} aria-labelledby={ariaLabelledby}>
        {#each items as entry, index (key(entry))}
          <li class="list-tile min-w-0">{@render item(entry, index)}</li>
        {/each}
      </ul>
    {:else if status === "ready"}
      {#if empty}
        {@render empty()}
      {:else}
        <p class="cv-body2 cv-text-secondary py-4 text-center">{emptyText ?? labels.empty}</p>
      {/if}
    {/if}

    {#if showPlaceholders}{@render placeholders()}{/if}

    {#if mode === "infinite"}
      {#if loadMoreError}
        <div class="cv-alert cv-alert--error mt-2" role="alert">
          <div class="cv-alert__message">{labels.loadMoreError}</div>
          <div class="cv-alert__action">
            <button
              type="button"
              class="cv-button cv-button--small"
              onclick={() => void onloadmore()}
            >
              {labels.retry}
            </button>
          </div>
        </div>
      {:else if status === "ready"}
        <InfiniteScroll onload={onloadmore} {hasMore} loading={loadingMore}>
          {#snippet end()}
            {#if items.length > 0}
              <p class="cv-caption cv-text-secondary py-4 text-center">{labels.noMore}</p>
            {/if}
          {/snippet}
        </InfiniteScroll>
      {/if}
    {:else if pageCount > 1}
      <Pagination
        count={pageCount}
        {page}
        hrefFor={hrefForPage}
        color="primary"
        labels={labels.pagination}
        class="mt-4 flex justify-center"
      />
    {/if}
  {/if}
</div>

<style>
  .list-grid {
    display: grid;
    grid-template-columns: repeat(var(--cv-cols-xs), minmax(0, 1fr));
    gap: 8px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  @media (min-width: 600px) {
    .list-grid {
      grid-template-columns: repeat(var(--cv-cols-sm), minmax(0, 1fr));
    }
  }

  @media (min-width: 900px) {
    .list-grid {
      grid-template-columns: repeat(var(--cv-cols-md), minmax(0, 1fr));
    }
  }

  @media (min-width: 1200px) {
    .list-grid {
      grid-template-columns: repeat(var(--cv-cols-lg), minmax(0, 1fr));
    }
  }

  @media (min-width: 1536px) {
    .list-grid {
      grid-template-columns: repeat(var(--cv-cols-xl), minmax(0, 1fr));
    }
  }

  /* Tiles off screen skip layout and paint until they come near the viewport. Paint
     containment clips to the tile's box, so each tile reaches 4px into the 8px gap (padding,
     cancelled by a negative margin) to keep the card shadow; tiles still do not overlap, and
     the layout is unchanged. `auto` remembers a tile's height once it has been shown. */
  .list-tile {
    content-visibility: auto;
    contain-intrinsic-size: auto 240px;
    margin: -4px;
    padding: 4px;
  }

  /* As many skeletons as fill `--rows` rows at the current width: the rows past them have no
     height and are clipped. */
  .list-placeholders {
    grid-template-rows: repeat(var(--rows), auto);
    grid-auto-rows: 0;
    row-gap: 0;
    overflow: hidden;
  }

  .list-placeholders > div {
    padding-bottom: 8px;
  }

  .list-placeholders--after {
    padding-top: 8px;
  }
</style>
