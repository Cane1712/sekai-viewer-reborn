<!-- The regions that have this item, linking to the same page in each; shown only when more than
     one region has it. -->
<script lang="ts">
  import { regionLabels, type SupportedRegion } from "#content/lib/domain/regions.js";
  import DetailRow from "./DetailRow.svelte";

  type Props = {
    label: string;
    regions: readonly SupportedRegion[];
    current: SupportedRegion;
    /** The same page in another region. */
    hrefFor: (region: SupportedRegion) => string;
    divider?: boolean;
  };

  let { label, regions, current, hrefFor, divider = true }: Props = $props();
</script>

{#if regions.length > 1}
  <DetailRow {label} {divider}>
    <span class="flex flex-wrap justify-end gap-1" data-region-chips>
      {#each regions as region (region)}
        <a
          href={hrefFor(region)}
          class={[
            "cv-chip cv-chip--small cv-chip--clickable",
            region === current && "cv-chip--primary"
          ]}
          aria-current={region === current ? "page" : undefined}
          data-region={region}
        >
          <span class="cv-chip__label">{regionLabels[region]}</span>
        </a>
      {/each}
    </span>
  </DetailRow>
{/if}
