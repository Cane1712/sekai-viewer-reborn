<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { StoryNeighbors } from "#lib/story/story-neighbors.js";
  import { focusRing } from "./story-reader-classes";

  /**
   * Previous / next episode links shared by both reader modes. `cards` is the
   * wide pair below the Live2D stage; `panel` is the stacked pair inside the
   * text reader's side column (side by side on narrow screens).
   */
  interface Props {
    neighbors: StoryNeighbors;
    hrefFor: (storyId: string) => string;
    labels: { nav: string; previous: string; next: string };
    variant: "cards" | "panel";
  }

  let { neighbors, hrefFor, labels, variant }: Props = $props();

  const layouts = {
    cards: {
      nav: "grid gap-3 sm:grid-cols-2",
      link: "min-h-14 rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default) px-4 py-3 hover:border-primary/50",
      previous: "sm:col-start-1",
      next: "sm:col-start-2"
    },
    panel: {
      nav: "grid grid-cols-2 gap-2 lg:grid-cols-1",
      link: "min-h-11 rounded-xl bg-(--archive-surface-sunken) px-3 py-2.5 hover:text-primary",
      previous: "col-start-1",
      next: "col-start-2 lg:col-start-1"
    }
  } as const;
  const layout = $derived(layouts[variant]);
  const linkBase =
    "flex min-w-0 items-center gap-3 text-(--archive-text-strong) transition-colors duration-150 motion-reduce:transition-none";
</script>

<nav aria-label={labels.nav} class={layout.nav}>
  {#if neighbors.previous}
    <a
      class={`${linkBase} ${layout.link} ${layout.previous} ${focusRing}`}
      href={hrefFor(neighbors.previous.storyId)}
      rel="prev"
    >
      <Icon icon="mdi:arrow-left" class="size-5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
      <span class="flex min-w-0 flex-col items-start">
        <span class="text-xs text-(--archive-text-muted)">{labels.previous}</span>
        <span class="max-w-full truncate text-sm font-semibold">{neighbors.previous.title}</span>
      </span>
    </a>
  {/if}
  {#if neighbors.next}
    <a
      class={`${linkBase} justify-end text-end ${layout.link} ${layout.next} ${focusRing}`}
      href={hrefFor(neighbors.next.storyId)}
      rel="next"
    >
      <span class="flex min-w-0 flex-col items-end">
        <span class="text-xs text-(--archive-text-muted)">{labels.next}</span>
        <span class="max-w-full truncate text-sm font-semibold">{neighbors.next.title}</span>
      </span>
      <Icon icon="mdi:arrow-right" class="size-5 shrink-0 rtl:-scale-x-100" aria-hidden="true" />
    </a>
  {/if}
</nav>
