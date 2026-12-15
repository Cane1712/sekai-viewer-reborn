<!-- The order uses sort-ascending / sort-descending icons rather than arrows that read as upload
     and download. -->
<script lang="ts" module>
  export type SortOrder = "asc" | "desc";
  export type SortByOption<K extends string = string> = {
    value: K;
    /** An `mdi:*` icon, shown without text; `label` names it. */
    icon: string;
    label: string;
  };
</script>

<script lang="ts" generics="K extends string">
  import Icon from "@iconify/svelte";
  import { classicIcon } from "@platform/ui-classic";

  type Props = {
    order: SortOrder;
    onorderchange: (order: SortOrder) => void;
    sortBy?: K;
    sortByOptions?: readonly SortByOption<K>[];
    onsortbychange?: (sortBy: K) => void;
    labels: { sortOrder: string; sortBy: string; ascending: string; descending: string };
  };

  let {
    order,
    onorderchange,
    sortBy,
    sortByOptions = [],
    onsortbychange,
    labels
  }: Props = $props();

  const orders: { value: SortOrder; icon: string; label: () => string }[] = [
    { value: "asc", icon: "mdi:sort-ascending", label: () => labels.ascending },
    { value: "desc", icon: "mdi:sort-descending", label: () => labels.descending }
  ];
</script>

<div class="cv-toggle-button-group" role="group" aria-label={labels.sortOrder}>
  {#each orders as option (option.value)}
    {@const selected = option.value === order}
    <button
      type="button"
      class="cv-toggle-button cv-toggle-button--primary"
      aria-pressed={selected}
      aria-label={option.label()}
      title={option.label()}
      onclick={() => {
        if (!selected) onorderchange(option.value);
      }}
    >
      <Icon icon={classicIcon(option.icon)} width="24" height="24" aria-hidden="true" />
    </button>
  {/each}
</div>
{#if sortByOptions.length > 0}
  <div class="cv-toggle-button-group" role="group" aria-label={labels.sortBy}>
    {#each sortByOptions as option (option.value)}
      {@const selected = option.value === sortBy}
      <button
        type="button"
        class="cv-toggle-button cv-toggle-button--primary"
        aria-pressed={selected}
        aria-label={option.label}
        title={option.label}
        onclick={() => {
          if (!selected) onsortbychange?.(option.value);
        }}
      >
        <Icon icon={option.icon} width="24" height="24" aria-hidden="true" />
      </button>
    {/each}
  </div>
{/if}
