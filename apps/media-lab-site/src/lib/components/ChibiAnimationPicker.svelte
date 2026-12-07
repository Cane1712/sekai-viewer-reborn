<script lang="ts">
  import Icon from "@iconify/svelte";
  import { studioPanelClass } from "#lib/styles/model-browser.js";

  export interface ChibiAnimationPickerLabels {
    title: string;
    filterLabel: string;
    filterPlaceholder: string;
    noMatches: string;
    /** Labels the number of listed animations. */
    count: (count: number) => string;
  }

  interface Props {
    animations: readonly string[];
    selected: string;
    labels: ChibiAnimationPickerLabels;
    disabled?: boolean;
    onSelect: (animation: string) => void;
  }

  let { animations, selected, labels, disabled = false, onSelect }: Props = $props();

  let filter = $state("");
  // A filter typed for one model would hide the next model's selection.
  $effect(() => {
    void animations;
    filter = "";
  });
  const visibleAnimations = $derived.by(() => {
    const query = filter.trim().toLowerCase();
    return query ? animations.filter((name) => name.toLowerCase().includes(query)) : animations;
  });
</script>

<section class={studioPanelClass} aria-labelledby="chibi-animation-title">
  <div class="flex items-baseline justify-between gap-3">
    <h2 id="chibi-animation-title" class="text-base font-semibold text-(--archive-text-strong)">
      {labels.title}
    </h2>
    <span class="text-xs text-(--archive-text-muted) tabular-nums">
      {labels.count(visibleAnimations.length)}
    </span>
  </div>
  <div class="relative">
    <Icon
      icon="mdi:magnify"
      class="pointer-events-none absolute inset-s-3 top-1/2 z-10 size-5 -translate-y-1/2 opacity-60"
      aria-hidden="true"
    />
    <input
      type="search"
      class="input min-h-11 w-full bg-(--archive-surface-sunken) ps-10"
      aria-label={labels.filterLabel}
      placeholder={labels.filterPlaceholder}
      autocomplete="off"
      {disabled}
      bind:value={filter}
    />
  </div>
  <!-- Fixed height: the list keeps its geometry while the model loads. -->
  <div class="h-72 overflow-y-auto lg:h-96">
    {#if visibleAnimations.length > 0}
      <ul class="flex flex-col gap-0.5" role="list">
        {#each visibleAnimations as animation (animation)}
          <li>
            <button
              type="button"
              class={`btn btn-ghost min-h-11 w-full justify-start rounded-lg border-transparent px-3 font-mono text-sm font-normal break-all focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary ${animation === selected ? "bg-primary/15 text-(--archive-text-strong)" : "text-(--archive-text-muted)"}`}
              aria-pressed={animation === selected}
              {disabled}
              onclick={() => onSelect(animation)}>{animation}</button
            >
          </li>
        {/each}
      </ul>
    {:else if animations.length > 0}
      <p class="p-4 text-sm text-(--archive-text-muted)" role="status">{labels.noMatches}</p>
    {/if}
  </div>
</section>
