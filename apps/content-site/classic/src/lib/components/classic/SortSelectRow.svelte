<script lang="ts" generics="K extends string">
  import { Select } from "@platform/ui-classic";
  import FilterRow from "./FilterRow.svelte";
  import type { SortOrder } from "./SortToggle.svelte";

  type Props = {
    order: SortOrder;
    onorderchange: (order: SortOrder) => void;
    sortBy?: K;
    sortByOptions?: readonly { value: K; label: string }[];
    onsortbychange?: (sortBy: K) => void;
    labels: {
      sort: string;
      sortOrder: string;
      sortBy: string;
      ascending: string;
      descending: string;
    };
  };

  let {
    order,
    onorderchange,
    sortBy,
    sortByOptions = [],
    onsortbychange,
    labels
  }: Props = $props();

  const orderOptions = $derived([
    { value: "asc", label: labels.ascending },
    { value: "desc", label: labels.descending }
  ]);
</script>

<FilterRow label={labels.sort}>
  <div class="flex flex-wrap gap-2">
    <div class="min-w-[100px]">
      <Select
        label={labels.sortOrder}
        value={order}
        options={orderOptions}
        size="small"
        onchange={(value: string) => onorderchange(value === "asc" ? "asc" : "desc")}
      />
    </div>
    {#if sortByOptions.length > 0 && sortBy !== undefined}
      <div class="min-w-[100px]">
        <Select
          label={labels.sortBy}
          value={sortBy}
          options={sortByOptions}
          size="small"
          onchange={(value: string) => {
            const option = sortByOptions.find((entry) => entry.value === value);
            if (option) onsortbychange?.(option.value);
          }}
        />
      </div>
    {/if}
  </div>
</FilterRow>
