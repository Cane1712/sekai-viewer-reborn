<script lang="ts">
  import {
    askedRegion,
    classicStoryCategoryOrder,
    isCategoryEnabled,
    selectorCrumbs,
    selectorHref,
    withRegion,
    type ClassicReaderKind,
    type ClassicStoryCategory,
    type ClassicStoryCategoryName,
    type SelectorLevel
  } from "#classic/story/classic-story.js";
  import { page } from "$app/state";
  import type { ComponentProps } from "svelte";
  import { selectorSearch, SELECTOR_PAGE_SIZE } from "#classic/story/selector-filter.js";
  import SelectorFilterPanel from "./SelectorFilterPanel.svelte";
  import StoryBreadcrumbs from "./StoryBreadcrumbs.svelte";
  import { pageContentTransText } from "#classic/story/content-translation.svelte.js";
  import StorySelectorGrid from "./StorySelectorGrid.svelte";
  import StoryTypeGrid from "./StoryTypeGrid.svelte";

  interface Props {
    kind: ClassicReaderKind;
    category?: ClassicStoryCategory;
    segments?: string[];
    level?: SelectorLevel | null;
    categoryLabels: Record<ClassicStoryCategoryName, string>;
    labels: {
      title: string;
      breadcrumb: string;
      loadFailed: string;
      grid: { character: string; selectAll: string; clear: string; empty: string };
      /** Left out, the filter panel does not show. */
      filter?: ComponentProps<typeof SelectorFilterPanel>["labels"] & {
        eventCount: (count: number) => string;
        cardCount: (count: number) => string;
        loadMore: string;
        noMatch: string;
      };
    };
  }

  let { kind, category, segments = [], level, categoryLabels, labels }: Props = $props();

  const region = $derived(askedRegion(page.url.searchParams));
  const crumbs = $derived(
    selectorCrumbs({
      kind,
      region,
      rootLabel: labels.title,
      category,
      categoryLabel: category ? categoryLabels[category] : undefined,
      segments,
      trail: level?.trail,
      trailKeys: level?.trailKeys
    }).map((crumb) => ({
      ...crumb,
      label: crumb.contentKey ? pageContentTransText(crumb.contentKey, crumb.label) : crumb.label
    }))
  );
  const filter = $derived(level?.filter && labels.filter ? level.filter : null);
  const filterActive = $derived(
    !!filter &&
      (filter.value.q !== "" ||
        (filter.kind === "event"
          ? filter.value.eventTypes.length + filter.value.units.length > 0
          : filter.value.rarities.length + filter.value.attrs.length + filter.value.skills.length >
            0))
  );
  // "Load more" widens the window by one page; it replaces the history entry so Back leaves
  // the list instead of stepping through its pages.
  const loadMoreHref = $derived.by(() => {
    if (!filter || filter.shown >= filter.total) return null;
    const entries = [...page.url.searchParams].filter(([key]) => key !== "limit");
    return `${page.url.pathname}${selectorSearch(page.url.searchParams, entries, filter.shown + SELECTOR_PAGE_SIZE)}`;
  });

  const types = $derived(
    classicStoryCategoryOrder.map((key) => ({
      key,
      label: categoryLabels[key],
      href: isCategoryEnabled(kind, key) ? withRegion(selectorHref(kind, key), region) : null
    }))
  );
</script>

<h1 class="cv-page-header">{labels.title}</h1>
<StoryBreadcrumbs {crumbs} label={labels.breadcrumb} />
<div class="mt-2">
  {#if !category}
    <StoryTypeGrid {types} />
  {:else if level}
    {#if filter && labels.filter}
      <SelectorFilterPanel
        filterState={filter}
        labels={labels.filter}
        countText={filter.kind === "event"
          ? labels.filter.eventCount(filter.total)
          : labels.filter.cardCount(filter.total)}
      />
    {/if}
    <StorySelectorGrid
      tiles={level.tiles}
      layout={level.layout}
      outline={level.outline}
      characterOptions={level.characterOptions}
      tileCharacters={level.tileCharacters}
      stretch={level.stretch}
      imageAspect={level.imageAspect}
      labels={filterActive && labels.filter
        ? { ...labels.grid, empty: labels.filter.noMatch }
        : labels.grid}
    />
    {#if loadMoreHref && labels.filter}
      <div class="mt-4 flex justify-center">
        <a
          class="cv-button cv-button--outlined cv-link-plain"
          href={loadMoreHref}
          data-sveltekit-reset="false"
          data-sveltekit-replacestate
          data-load-more>{labels.filter.loadMore}</a
        >
      </div>
    {/if}
  {:else}
    <div class="cv-alert cv-alert--error" role="alert">
      <div class="cv-alert__message">{labels.loadFailed}</div>
    </div>
  {/if}
</div>
