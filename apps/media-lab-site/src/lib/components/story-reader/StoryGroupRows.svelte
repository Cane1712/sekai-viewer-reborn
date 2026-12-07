<script lang="ts">
  import Icon from "@iconify/svelte";
  import PickerStatus from "./PickerStatus.svelte";
  import { focusRing, panelClass, placeholderClass, tileClass } from "./picker-styles";
  import {
    episodeEyebrow,
    filterStoryGroups,
    type StoryCatalogGroup,
    type StoryOpener,
    type StoryPickerLabels
  } from "./story-picker-view";

  /**
   * Grouped story list (special stories and the fallback list): with
   * `linkSingles`, a group of one episode is a direct link; other groups
   * expand in place with their episode links in two columns. A single
   * episode's own number is not shown; episode links read "Episode N". The catalog
   * carries no artwork for these groups, so each row shows the placeholder
   * tile.
   */
  let {
    labels,
    groups,
    query,
    linkSingles,
    storyHref,
    onOpenStory
  }: {
    labels: StoryPickerLabels;
    groups: StoryCatalogGroup[];
    query: string;
    linkSingles: boolean;
    storyHref: (storyId: string) => string;
    onOpenStory: StoryOpener;
  } = $props();

  const filteredGroups = $derived(filterStoryGroups(groups, query));
  const rowGrid =
    "grid min-h-16 grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3.5 p-2 pe-3.5 sm:grid-cols-[6rem_minmax(0,1fr)_auto]";
</script>

{#snippet thumb()}
  <span class={`aspect-280/144 w-full rounded-lg ${placeholderClass}`} aria-hidden="true">
    <Icon icon="mdi:book-open-variant-outline" class="size-6" />
  </span>
{/snippet}

{#if filteredGroups.length === 0}
  <PickerStatus kind="empty" text={groups.length > 0 ? labels.noMatch : labels.empty} />
{:else}
  <ul class="grid gap-2.5" role="list">
    {#each filteredGroups as group (group.key)}
      {@const singleEpisode = linkSingles && group.items.length === 1 ? group.items[0] : null}
      <li class="min-w-0">
        {#if singleEpisode}
          <a
            class={`group ${rowGrid} rounded-2xl ${tileClass}`}
            href={storyHref(singleEpisode.storyId)}
            onclick={(event) => onOpenStory(event, singleEpisode.storyId)}
          >
            {@render thumb()}
            <span class="min-w-0">
              <span class="block truncate text-sm font-semibold text-(--archive-text-strong)"
                >{group.label}</span
              >
            </span>
            <Icon
              icon="mdi:arrow-right"
              class="size-5 shrink-0 text-(--archive-text-muted) group-hover:text-primary rtl:-scale-x-100"
              aria-hidden="true"
            />
          </a>
        {:else}
          <details class={`group ${panelClass}`}>
            <summary
              class={`${rowGrid} list-none rounded-2xl [&::-webkit-details-marker]:hidden ${focusRing}`}
            >
              {@render thumb()}
              <span class="min-w-0">
                <span class="block truncate text-sm font-semibold text-(--archive-text-strong)"
                  >{group.label}</span
                >
                <span class="block text-xs text-(--archive-text-muted) tabular-nums"
                  >{labels.episodeCount(group.items.length)}</span
                >
              </span>
              <Icon
                icon="mdi:chevron-down"
                class="size-5 shrink-0 text-(--archive-text-muted) transition-transform duration-150 group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>
            <ul class="grid gap-2 px-2 pb-2 sm:grid-cols-2" role="list">
              {#each group.items as item (item.storyId)}
                <li class="min-w-0">
                  <a
                    class={`flex min-h-11 items-center gap-2.5 rounded-xl bg-(--archive-surface-sunken) px-3.5 py-2 text-sm font-medium text-(--archive-text-default) hover:text-primary ${focusRing}`}
                    href={storyHref(item.storyId)}
                    onclick={(event) => onOpenStory(event, item.storyId)}
                  >
                    {#if item.sublabel}
                      <span class="shrink-0 text-xs font-bold text-primary"
                        >{episodeEyebrow(item.sublabel, labels.episodeNumber)}</span
                      >
                    {/if}
                    <span class="min-w-0 truncate">{item.label}</span>
                  </a>
                </li>
              {/each}
            </ul>
          </details>
        {/if}
      </li>
    {/each}
  </ul>
{/if}
