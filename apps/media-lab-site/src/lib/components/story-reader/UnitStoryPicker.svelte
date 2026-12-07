<script lang="ts">
  import { UnitIconBadge } from "@platform/ui-shell";
  import { useRegionSelection } from "#lib/region-selection.svelte.js";
  import PickerStatus from "./PickerStatus.svelte";
  import StoryEpisodeRow from "./StoryEpisodeRow.svelte";
  import { focusRing } from "./picker-styles";
  import {
    episodeEyebrow,
    filterStoryUnits,
    pickSelectedOrFirst,
    sumBy,
    type StoryOpener,
    type StoryPickerLabels,
    type StoryUnitCatalogView
  } from "./story-picker-view";

  /**
   * Unit story picker: a scrolling row of unit chips; the chosen unit (the
   * first one by default) shows its story lines and episodes below.
   */
  let {
    labels,
    units,
    query,
    storyHref,
    onOpenStory
  }: {
    labels: StoryPickerLabels;
    units: StoryUnitCatalogView[];
    query: string;
    storyHref: (storyId: string) => string;
    onOpenStory: StoryOpener;
  } = $props();

  const regionSelection = useRegionSelection();
  let selectedUnit = $state<string | null>(null);

  $effect(() => {
    // A region change drops the unit choice (the picker stays mounted across region switches).
    void regionSelection.primary;
    selectedUnit = null;
  });

  const filteredUnits = $derived(filterStoryUnits(units, query));
  const shownUnit = $derived(pickSelectedOrFirst(filteredUnits, (unit) => unit.unit, selectedUnit));
  const unitNameBySlug = $derived(
    new Map(units.map((unit) => [unit.unit, unit.unitName] as const))
  );
  const shownEpisodeCount = $derived(
    shownUnit ? sumBy(shownUnit.groups, (group) => group.episodes.length) : 0
  );
</script>

{#if shownUnit}
  <!-- `relative` keeps the row the containing block of anything visually hidden inside it. -->
  <ul
    class="relative flex min-w-0 gap-2 overflow-x-auto pb-1"
    role="list"
    aria-label={labels.filterUnit}
  >
    {#each filteredUnits as unit (unit.unit)}
      {@const active = shownUnit.unit === unit.unit}
      <li class="shrink-0">
        <button
          type="button"
          aria-pressed={active}
          class={`flex min-h-13 items-center gap-2.5 rounded-xl border ps-2 pe-4 text-sm font-semibold whitespace-nowrap transition-colors duration-150 motion-reduce:transition-none ${active ? "border-primary bg-primary/15 text-(--archive-text-strong)" : "border-(--archive-border-subtle) bg-(--archive-surface-default) text-(--archive-text-muted) hover:border-primary/50"} ${focusRing}`}
          onclick={() => (selectedUnit = unit.unit)}
        >
          <UnitIconBadge unit={unit.unit} />
          {unit.unitName}
        </button>
      </li>
    {/each}
  </ul>

  <section aria-labelledby="unit-story-title" class="flex min-w-0 flex-col gap-3">
    <h2
      id="unit-story-title"
      class="flex flex-wrap items-baseline gap-x-2 text-lg font-semibold text-(--archive-text-strong)"
    >
      {shownUnit.unitName}
      <small class="text-sm font-normal text-(--archive-text-muted) tabular-nums">
        {labels.episodeCount(shownEpisodeCount)}
      </small>
    </h2>
    {#if shownEpisodeCount === 0}
      <PickerStatus kind="empty" text={labels.noMatch} />
    {/if}
    {#each shownUnit.groups as group (group.groupId)}
      <div class="flex min-w-0 flex-col gap-2.5">
        {#if group.categoryUnit !== "none"}
          <h3
            class="flex flex-wrap items-baseline gap-x-2 font-semibold text-(--archive-text-strong)"
          >
            {unitNameBySlug.get(group.categoryUnit) ?? group.categoryUnit}
            <small class="text-sm font-normal text-(--archive-text-muted) tabular-nums">
              {labels.episodeCount(group.episodes.length)}
            </small>
          </h3>
        {/if}
        {#if group.outline}
          <p class="max-w-prose text-sm/6 text-(--archive-text-muted)">{group.outline}</p>
        {/if}
        <ul class="grid gap-2.5 md:grid-cols-2" role="list">
          {#each group.episodes as episode (episode.storyId)}
            <li class="min-w-0">
              <StoryEpisodeRow
                href={storyHref(episode.storyId)}
                onclick={(event) => onOpenStory(event, episode.storyId)}
                imageUrl={episode.bannerUrl}
                eyebrow={episodeEyebrow(episode.sublabel, labels.episodeNumber)}
                title={episode.title}
              />
            </li>
          {/each}
        </ul>
      </div>
    {/each}
  </section>
{:else}
  <PickerStatus kind="empty" text={units.length > 0 ? labels.noMatch : labels.empty} />
{/if}
