<!-- Build `options` with `characterFilterOptions`, `unitFilterOptions` or
     `attributeFilterOptions`. A single-select filter passes one value or none. -->
<script lang="ts" generics="V extends string | number">
  import FilterIconButton from "./FilterIconButton.svelte";
  import FilterRow from "./FilterRow.svelte";
  import type { IconFilterOption } from "./filter-icons.js";

  type Props = {
    label: string;
    options: readonly IconFilterOption<V>[];
    selected: readonly V[];
    ontoggle: (value: V) => void;
    /** The caption's width from md, as FilterRow's. */
    labelSpan?: 1 | 2;
    /** Character rows wrap, so their caption sits at the top. */
    align?: "center" | "start";
  };

  let { label, options, selected, ontoggle, align = "center", labelSpan = 1 }: Props = $props();
  const labelId = $props.id();
</script>

<FilterRow {label} {labelId} {align} {labelSpan}>
  <div class="flex flex-wrap gap-2" role="group" aria-labelledby={labelId}>
    {#each options as option (option.value)}
      <FilterIconButton
        src={option.src}
        label={option.label}
        selected={selected.includes(option.value)}
        onclick={() => ontoggle(option.value)}
      />
    {/each}
  </div>
</FilterRow>
