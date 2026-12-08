<script lang="ts">
  import Icon from "@iconify/svelte";
  import { PlaceholderImage, UnitIconBadge } from "@platform/ui-shell";
  import PickerStatus from "./PickerStatus.svelte";
  import { tileClass } from "./picker-styles";
  import {
    filterStoryCharacters,
    groupStoryCharactersByUnit,
    type StoryCharacterEntry,
    type StoryOpener,
    type StoryPickerLabels,
    type StoryUnitOption
  } from "./story-picker-view";

  /**
   * Character story picker: one avatar tile per character's profile story,
   * grouped by unit in the game's order; characters without a known unit
   * come last under "Other characters". Unit names are the region's
   * in-game names (`unitProfiles`); a unit without one shows its slug.
   */
  let {
    labels,
    characters,
    unitOptions,
    query,
    storyHref,
    onOpenStory
  }: {
    labels: StoryPickerLabels;
    characters: StoryCharacterEntry[];
    unitOptions: StoryUnitOption[];
    query: string;
    storyHref: (storyId: string) => string;
    onOpenStory: StoryOpener;
  } = $props();

  const unitNameBySlug = $derived(
    new Map(unitOptions.map((option) => [option.value, option.label] as const))
  );
  const unitGroups = $derived(groupStoryCharactersByUnit(filterStoryCharacters(characters, query)));
</script>

{#if unitGroups.length > 0}
  <div class="flex min-w-0 flex-col gap-6">
    {#each unitGroups as group (group.unit ?? "other")}
      {@const headingId = `character-unit-${group.unit ?? "other"}`}
      <section aria-labelledby={headingId} class="flex min-w-0 flex-col gap-3">
        <h2
          id={headingId}
          class="flex flex-wrap items-center gap-x-2 gap-y-1 text-lg font-semibold text-(--archive-text-strong)"
        >
          {#if group.unit}
            <UnitIconBadge unit={group.unit} />
            {unitNameBySlug.get(group.unit) ?? group.unit}
          {:else}
            {labels.otherCharacters}
          {/if}
          <small class="text-sm font-normal text-(--archive-text-muted) tabular-nums">
            {labels.characterCount(group.characters.length)}
          </small>
        </h2>
        <ul
          class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6"
          role="list"
        >
          {#each group.characters as character (character.characterId)}
            <li class="min-w-0">
              <a
                class={`group flex min-h-11 flex-col items-center gap-2 rounded-2xl px-3 py-4 ${tileClass}`}
                href={storyHref(character.storyId)}
                onclick={(event) => onOpenStory(event, character.storyId)}
              >
                <span
                  class="relative flex size-16 items-center justify-center overflow-hidden rounded-full border border-(--archive-border-subtle) bg-(--archive-surface-sunken) text-(--archive-text-muted)"
                  aria-hidden="true"
                >
                  {#if character.avatarUrl}
                    <PlaceholderImage
                      placeholder="parent"
                      src={character.avatarUrl}
                      alt=""
                      loading="lazy"
                      class="size-full object-cover object-top"
                    />
                  {:else}
                    <Icon icon="mdi:account" class="size-8" />
                  {/if}
                </span>
                <span
                  class="w-full truncate text-center text-sm font-semibold text-(--archive-text-strong) group-hover:text-primary"
                  >{character.name ?? `#${character.characterId}`}</span
                >
              </a>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
{:else}
  <PickerStatus kind="empty" text={characters.length > 0 ? labels.noMatch : labels.empty} />
{/if}
