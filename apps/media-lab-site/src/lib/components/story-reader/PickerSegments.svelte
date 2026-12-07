<script lang="ts">
  import Icon from "@iconify/svelte";
  import { segmentClass, segmentGroupClass } from "./picker-styles";
  import type { SortOrder } from "./story-picker-view";

  /**
   * Labelled segmented control. Each option is a toggle button; with a
   * `direction`, the chosen option also shows the sort order arrow.
   */
  let {
    label,
    options,
    selected,
    direction,
    directionLabels,
    onselect
  }: {
    label: string;
    options: readonly { value: string; label: string }[];
    selected: string | null;
    direction?: SortOrder;
    /** Screen-reader text for the order shown by the arrow. */
    directionLabels?: Record<SortOrder, string>;
    onselect: (value: string) => void;
  } = $props();
</script>

<div class={segmentGroupClass} role="group" aria-label={label}>
  {#each options as option (option.value)}
    {@const active = selected === option.value}
    <button
      type="button"
      aria-pressed={active}
      class={segmentClass(active)}
      onclick={() => onselect(option.value)}
    >
      {option.label}
      {#if active && direction}
        <Icon
          icon={direction === "asc" ? "mdi:arrow-up" : "mdi:arrow-down"}
          class="size-4"
          aria-hidden="true"
        />
        {#if directionLabels}
          <span class="sr-only">{directionLabels[direction]}</span>
        {/if}
      {/if}
    </button>
  {/each}
</div>
