<script lang="ts">
  import Icon from "@iconify/svelte";
  import type { CardListViewMode } from "#content/lib/card-list-view.js";

  type Props = {
    value: CardListViewMode;
    modes?: readonly CardListViewMode[];
    onchange: (mode: CardListViewMode) => void;
    labels: { viewMode: string; view: Record<CardListViewMode, string> };
  };

  let { value, modes = ["grid", "agenda", "comfy"], onchange, labels }: Props = $props();

  const icons: Record<CardListViewMode, [selected: string, idle: string]> = {
    grid: ["mdi:view-grid", "mdi:view-grid-outline"],
    agenda: ["mdi:view-agenda", "mdi:view-agenda-outline"],
    comfy: ["mdi:view-comfy", "mdi:view-comfy-outline"]
  };
</script>

<div class="cv-toggle-button-group" role="group" aria-label={labels.viewMode}>
  {#each modes as mode (mode)}
    {@const selected = mode === value}
    <button
      type="button"
      class="cv-toggle-button cv-toggle-button--primary"
      aria-pressed={selected}
      aria-label={labels.view[mode]}
      title={labels.view[mode]}
      onclick={() => {
        if (!selected) onchange(mode);
      }}
    >
      <Icon icon={icons[mode][selected ? 0 : 1]} width="24" height="24" aria-hidden="true" />
    </button>
  {/each}
</div>
