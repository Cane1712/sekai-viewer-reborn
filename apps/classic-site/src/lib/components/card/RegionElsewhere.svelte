<!-- For an item the region lacks: the regions that have it, linking to the same page there. -->
<script lang="ts">
  import { regionLabels, type SupportedRegion } from "#content/lib/domain/regions.js";

  type Props = {
    /** Names the chips for assistive technology ("Regions"). */
    label: string;
    regions?: readonly string[] | null;
    /** The same page in another region. */
    hrefFor: (region: SupportedRegion) => string;
  };

  let { label, regions = [], hrefFor }: Props = $props();

  const known = $derived(
    (regions ?? []).filter((region): region is SupportedRegion =>
      Object.hasOwn(regionLabels, region)
    )
  );
</script>

{#if known.length > 0}
  <nav class="mt-2 flex flex-wrap items-center gap-1" aria-label={label} data-region-elsewhere>
    {#each known as region (region)}
      <a
        href={hrefFor(region)}
        class="cv-chip cv-chip--small cv-chip--clickable"
        data-region={region}
      >
        <span class="cv-chip__label">{regionLabels[region]}</span>
      </a>
    {/each}
  </nav>
{/if}
