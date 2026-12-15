<script lang="ts">
  export type ActiveFilterChip = { key: string; label: string; onremove: () => void };

  type Props = {
    chips: readonly ActiveFilterChip[];
    listLabel: string;
    /** The accessible name of a chip's delete button, for example "Remove filter: Rare". */
    removeLabel: (label: string) => string;
    clearAllLabel: string;
    onclearall: () => void;
  };

  let { chips, listLabel, removeLabel, clearAllLabel, onclearall }: Props = $props();
</script>

{#if chips.length > 0}
  <div class="mb-2 flex flex-wrap items-center gap-2">
    <ul class="m-0 flex list-none flex-wrap gap-2 p-0" aria-label={listLabel}>
      {#each chips as chip (chip.key)}
        <li class="cv-chip cv-chip--small cv-chip--outlined cv-chip--primary">
          <span class="cv-chip__label">{chip.label}</span>
          <button
            type="button"
            class="cv-chip__delete"
            aria-label={removeLabel(chip.label)}
            onclick={chip.onremove}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor"
              ><path
                d="M12 2C6.47 2 2 6.47 2 12s4.47 10 10 10 10-4.47 10-10S17.53 2 12 2zm5 13.59L15.59 17 12 13.41 8.41 17 7 15.59 10.59 12 7 8.41 8.41 7 12 10.59 15.59 7 17 8.41 13.41 12 17 15.59z"
              /></svg
            >
          </button>
        </li>
      {/each}
    </ul>
    <button type="button" class="cv-button cv-button--small cv-button--primary" onclick={onclearall}
      >{clearAllLabel}</button
    >
  </div>
{/if}
