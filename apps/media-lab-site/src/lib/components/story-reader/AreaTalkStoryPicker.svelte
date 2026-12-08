<script lang="ts">
  import { PlaceholderImage } from "@platform/ui-shell";
  import Icon from "@iconify/svelte";
  import AssetImage from "@platform/ui-shell/asset-image";
  import { useRegionSelection } from "#lib/region-selection.svelte.js";
  import { localCharacterAvatarUrl } from "#lib/story/character-avatar.js";
  import PickerStatus from "./PickerStatus.svelte";
  import { placeholderClass, tileClass } from "./picker-styles";
  import {
    filterStoryAreas,
    pickSelectedOrFirst,
    type StoryAreaEntry,
    type StoryOpener,
    type StoryPickerLabels
  } from "./story-picker-view";

  /**
   * Area talk picker: a scrolling row of area tiles; the chosen area (the
   * first one by default) lists its talks below with their cast avatars.
   */
  let {
    labels,
    areas,
    query,
    storyHref,
    onOpenStory
  }: {
    labels: StoryPickerLabels;
    areas: StoryAreaEntry[];
    query: string;
    storyHref: (storyId: string) => string;
    onOpenStory: StoryOpener;
  } = $props();

  const regionSelection = useRegionSelection();
  let selectedAreaId = $state<number | null>(null);

  $effect(() => {
    // A region change drops the area choice (the picker stays mounted across region switches).
    void regionSelection.primary;
    selectedAreaId = null;
  });

  const filteredAreas = $derived(filterStoryAreas(areas, query));
  const shownArea = $derived(
    pickSelectedOrFirst(filteredAreas, (area) => area.areaId, selectedAreaId)
  );
  const areaName = (area: StoryAreaEntry): string => area.name ?? `#${area.areaId}`;
</script>

{#if shownArea}
  <!-- `relative` keeps the row the containing block of anything visually hidden inside it. -->
  <ul
    class="relative flex min-w-0 gap-2.5 overflow-x-auto pb-1"
    role="list"
    aria-label={labels.areas}
  >
    {#each filteredAreas as area (area.areaId)}
      {@const active = shownArea.areaId === area.areaId}
      <li class="shrink-0">
        <button
          type="button"
          aria-pressed={active}
          class={`group block w-33 overflow-hidden text-start ${tileClass} ${active ? "border-primary" : ""}`}
          onclick={() => (selectedAreaId = area.areaId)}
        >
          <span class={`relative block aspect-16/10 w-full ${placeholderClass}`}>
            <Icon icon="mdi:map-marker-outline" class="size-7" aria-hidden="true" />
            {#if area.thumbnailUrl}
              <AssetImage
                src={area.thumbnailUrl}
                alt=""
                loadMode="visible"
                buttonClass="absolute inset-0"
                imageClass="absolute inset-0 size-full object-cover"
              />
            {/if}
          </span>
          <span
            class="block truncate px-2.5 pt-2 text-sm font-semibold text-(--archive-text-strong) group-hover:text-primary"
            >{areaName(area)}</span
          >
          <span class="block truncate px-2.5 pb-2 text-xs text-(--archive-text-muted)"
            >{area.subName ?? ""}&#8203;</span
          >
        </button>
      </li>
    {/each}
  </ul>

  <section aria-labelledby="area-talk-title" class="flex min-w-0 flex-col gap-3">
    <h2
      id="area-talk-title"
      class="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold text-(--archive-text-strong)"
    >
      {areaName(shownArea)}
      <small class="text-sm font-normal text-(--archive-text-muted) tabular-nums">
        {[shownArea.subName, labels.storyCount(shownArea.talks.length)].filter(Boolean).join(" · ")}
      </small>
    </h2>
    {#if shownArea.talks.length === 0}
      <PickerStatus kind="empty" text={labels.noMatch} />
    {/if}
    <ul class="grid gap-2.5 md:grid-cols-2" role="list">
      {#each shownArea.talks as talk, index (talk.storyId)}
        {@const title = talk.scriptId ?? talk.scenarioId ?? `#${talk.storyId}`}
        <li class="min-w-0">
          <a
            class={`grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 rounded-2xl px-3.5 py-2 ${tileClass}`}
            href={storyHref(talk.storyId)}
            onclick={(event) => onOpenStory(event, talk.storyId)}
          >
            <span class="flex shrink-0 items-center -space-x-2.5" aria-hidden="true">
              {#if talk.characterIds.length > 0}
                {#each talk.characterIds.slice(0, 6) as castId (castId)}
                  <PlaceholderImage
                    src={localCharacterAvatarUrl(castId) ?? undefined}
                    alt=""
                    loading="lazy"
                    class="size-9 rounded-full border-2 border-(--archive-surface-default) bg-(--archive-surface-sunken) object-cover object-top"
                  />
                {/each}
              {:else}
                <span
                  class="flex size-9 items-center justify-center rounded-full bg-(--archive-surface-sunken) text-xs font-bold text-(--archive-text-muted)"
                >
                  {index + 1}
                </span>
              {/if}
            </span>
            <span class="min-w-0">
              <span class="block truncate text-sm font-semibold text-(--archive-text-strong)"
                >{title}</span
              >
              {#if talk.scenarioId && talk.scenarioId !== title}
                <span class="block truncate text-xs text-(--archive-text-muted)"
                  >{talk.scenarioId}</span
                >
              {/if}
            </span>
            <code class="font-mono text-xs text-(--archive-text-muted)">#{talk.storyId}</code>
          </a>
        </li>
      {/each}
    </ul>
  </section>
{:else}
  <PickerStatus kind="empty" text={areas.length > 0 ? labels.noMatch : labels.empty} />
{/if}
