<script lang="ts">
  import RegionElsewhere from "#classic/components/card/RegionElsewhere.svelte";
  import type { SupportedRegion } from "#content/lib/domain/regions.js";

  type Props = {
    status: "loading" | "ready" | "notFound" | "error";
    loadingLabel: string;
    notFoundLabel: string;
    errorLabel: string;
    /** Regions that have the record this region lacks, linked under the not-found text. */
    elsewhere?: {
      regions?: readonly string[] | null;
      label: string;
      hrefFor: (region: SupportedRegion) => string;
    };
  };

  let { status, loadingLabel, notFoundLabel, errorLabel, elsewhere }: Props = $props();
</script>

{#if status === "loading"}
  <div class="flex min-h-[200px] items-center justify-center" role="status" aria-busy="true">
    <span class="cv-circular-progress" aria-label={loadingLabel}>
      <svg viewBox="22 22 44 44" aria-hidden="true"
        ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
      >
    </span>
  </div>
{:else if status === "notFound"}
  <p class="cv-body1 cv-text-secondary" role="status">{notFoundLabel}</p>
  {#if elsewhere}<RegionElsewhere {...elsewhere} />{/if}
{:else if status === "error"}
  <div class="cv-alert cv-alert--error" role="alert">
    <div class="cv-alert__message">{errorLabel}</div>
  </div>
{/if}
