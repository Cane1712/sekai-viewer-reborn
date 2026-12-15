<script lang="ts" generics="V extends string | number">
  import type { Snippet } from "svelte";
  import FilterChip from "./FilterChip.svelte";
  import FilterRow from "./FilterRow.svelte";

  type Props = {
    label: string;
    options: readonly { value: V; label: string }[];
    selected: readonly V[];
    ontoggle: (value: V) => void;
    /** The caption's width from md, as FilterRow's. */
    labelSpan?: 1 | 2;
    chip?: Snippet<[{ value: V; label: string }]>;
  };

  let { label, options, selected, ontoggle, chip, labelSpan = 1 }: Props = $props();
  const labelId = $props.id();
</script>

<FilterRow {label} {labelId} {labelSpan}>
  <div class="flex flex-wrap gap-2" role="group" aria-labelledby={labelId}>
    {#each options as option (option.value)}
      {#if chip}
        <FilterChip
          selected={selected.includes(option.value)}
          ariaLabel={option.label}
          onclick={() => ontoggle(option.value)}
        >
          {@render chip(option)}
        </FilterChip>
      {:else}
        <FilterChip
          selected={selected.includes(option.value)}
          label={option.label}
          onclick={() => ontoggle(option.value)}
        />
      {/if}
    {/each}
  </div>
</FilterRow>
