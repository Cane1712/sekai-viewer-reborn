<script lang="ts">
  import Icon from "@iconify/svelte";
  import PickerStatus from "./PickerStatus.svelte";
  import { tileClass } from "./picker-styles";
  import {
    filterStoryCharacters,
    type StoryCharacterEntry,
    type StoryOpener,
    type StoryPickerLabels
  } from "./story-picker-view";

  /** Character story picker: one avatar tile per character's profile story. */
  let {
    labels,
    characters,
    query,
    storyHref,
    onOpenStory
  }: {
    labels: StoryPickerLabels;
    characters: StoryCharacterEntry[];
    query: string;
    storyHref: (storyId: string) => string;
    onOpenStory: StoryOpener;
  } = $props();

  const filteredCharacters = $derived(filterStoryCharacters(characters, query));
</script>

{#if filteredCharacters.length > 0}
  <ul class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6" role="list">
    {#each filteredCharacters as character (character.characterId)}
      <li class="min-w-0">
        <a
          class={`group flex min-h-11 flex-col items-center gap-2 rounded-2xl px-3 py-4 ${tileClass}`}
          href={storyHref(character.storyId)}
          onclick={(event) => onOpenStory(event, character.storyId)}
        >
          <span
            class="flex size-16 items-center justify-center overflow-hidden rounded-full border border-(--archive-border-subtle) bg-(--archive-surface-sunken) text-(--archive-text-muted)"
            aria-hidden="true"
          >
            {#if character.avatarUrl}
              <img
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
{:else}
  <PickerStatus kind="empty" text={characters.length > 0 ? labels.noMatch : labels.empty} />
{/if}
