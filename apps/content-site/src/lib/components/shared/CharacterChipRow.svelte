<script lang="ts">
  import Icon from "@iconify/svelte";
  import { getLocalCharacterThumbnailAssetURL } from "#lib/assets/characters.js";
  import CharacterAvatar from "#lib/components/shared/CharacterAvatar.svelte";

  export type CharacterChip = {
    /** The value the filter selects, such as a character ID or a fixture tag ID. */
    id: number;
    /** The game character ID behind the chip, for its avatar and colour. */
    characterId: number | null;
    name: string;
  };

  let {
    headingId,
    heading,
    characters,
    selectedId,
    allLabel,
    status = "ready",
    loadingLabel = "",
    errorLabel = "",
    retryLabel = "",
    onSelect,
    onRetry
  }: {
    headingId: string;
    heading: string;
    characters: readonly CharacterChip[];
    selectedId: number | null;
    /** The first chip, which clears the filter; null leaves it out (for a row that a
     *  separate switch turns off). */
    allLabel: string | null;
    status?: "loading" | "ready" | "error";
    loadingLabel?: string;
    errorLabel?: string;
    retryLabel?: string;
    onSelect: (id: number | null) => void;
    onRetry?: () => void;
  } = $props();

  // daisyUI draws a `.btn` with `aria-pressed="true"` as its solid active state (primary
  // background, `--btn-fg` text) at rest, on hover, and on focus. A text-colour utility would
  // override that `--btn-fg` in every state, so the pressed chip names its readable colour,
  // `text-primary-content`, and leaves the background to daisyUI.
  const chipClass = (active: boolean): string =>
    `btn h-11 min-h-11 gap-2 rounded-full ps-1.5 pe-3 font-semibold whitespace-nowrap ${active ? "btn-primary border-transparent text-primary-content" : "btn-ghost border-(--archive-border-subtle) text-(--archive-text-muted)"}`;
</script>

<!-- One scrolling row of character chips, with an "All" chip first unless allLabel is null. -->
<section class="grid min-w-0 gap-2" aria-labelledby={headingId}>
  <h2 id={headingId} class="text-sm font-semibold text-(--archive-text-strong)">{heading}</h2>
  {#if status === "loading"}
    <p role="status" class="sr-only">{loadingLabel}</p>
    <div class="flex gap-2 overflow-hidden" aria-hidden="true">
      {#each Array.from({ length: 8 }) as _, index (index)}
        <div class="h-11 w-28 shrink-0 rounded-full bg-(--archive-surface-sunken)"></div>
      {/each}
    </div>
  {:else if status === "error"}
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
      <p role="alert" class="text-sm text-error">{errorLabel}</p>
      {#if onRetry}
        <button type="button" class="btn btn-link touch-target px-0" onclick={onRetry}>
          {retryLabel}
        </button>
      {/if}
    </div>
  {:else}
    <ul
      class="flex min-w-0 gap-2 overflow-x-auto pb-1"
      aria-labelledby={headingId}
      data-swipe-region-skip
    >
      {#if allLabel !== null}
        <li class="shrink-0">
          <button
            type="button"
            class={chipClass(selectedId === null)}
            aria-pressed={selectedId === null}
            onclick={() => onSelect(null)}
          >
            <span
              class="flex size-7 items-center justify-center rounded-full bg-(--archive-surface-sunken)"
              aria-hidden="true"
            >
              <Icon icon="mdi:account-group" class="size-4" />
            </span>
            {allLabel}
          </button>
        </li>
      {/if}
      {#each characters as character (character.id)}
        {@const active = character.id === selectedId}
        <li class="shrink-0">
          <button
            type="button"
            class={chipClass(active)}
            aria-pressed={active}
            onclick={() => onSelect(character.id)}
          >
            <CharacterAvatar
              src={getLocalCharacterThumbnailAssetURL(character.characterId)}
              characterId={character.characterId}
              label={character.name}
              variant="xs"
              decorative
            />
            {character.name}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
</section>
