<script lang="ts">
  import Icon from "@iconify/svelte";
  import MysekaiDetailHero from "./MysekaiDetailHero.svelte";

  let {
    status,
    loadingLabel,
    notFoundLabel,
    errorLabel,
    kind
  }: {
    status: "loading" | "ready" | "notFound" | "error";
    loadingLabel: string;
    notFoundLabel: string;
    errorLabel: string;
    /** Which detail page loads, so the placeholder keeps its hero and panel shape. */
    kind: "costume" | "fixture" | "material";
  } = $props();

  // Costume facts: how to obtain, colours, and designer or release date (3 columns from
  // `sm`); furniture facts: size, placement, area, and craft limit (4 columns from `md`).
  const factCells = $derived(kind === "costume" ? 3 : kind === "fixture" ? 4 : 0);
</script>

{#if status === "loading"}
  <div role="status" aria-busy="true" aria-label={loadingLabel}>
    <!-- Mirrors the detail layout: the shared hero, then the page's panels. -->
    <div aria-hidden="true" class="flex flex-col gap-4" data-testid="detail-skeleton">
      <MysekaiDetailHero>
        {#if factCells > 0}
          <div
            class={`grid grid-cols-2 gap-2.5 ${kind === "costume" ? "sm:grid-cols-3" : "md:grid-cols-4"}`}
            data-testid="detail-skeleton-facts"
          >
            {#each Array(factCells) as _, index (index)}
              <div class="skeleton h-14 rounded-xl"></div>
            {/each}
          </div>
        {:else}
          <!-- The material's description and harvest sites. -->
          <div class="skeleton h-4 w-full max-w-prose rounded"></div>
          <div class="skeleton h-6 w-1/2 rounded-full"></div>
        {/if}
      </MysekaiDetailHero>
      <!-- Furniture keeps two columns (material costs beside how to obtain), the craftable
           case; the loaded page stacks them only for furniture without a blueprint. -->
      <div
        class={`grid grid-cols-1 items-start gap-4 ${kind === "material" ? "" : "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"}`}
      >
        {#each kind === "material" ? [0] : [0, 1] as index (index)}
          <div class="content-card-shell rounded-2xl p-4 sm:p-5">
            <div class="skeleton h-5 w-32 rounded"></div>
            {#if kind === "material"}
              <!-- The furniture tiles it is used in. -->
              <div class="mt-4 grid grid-cols-3 gap-2 sm:grid-cols-4 sm:gap-3 lg:grid-cols-6">
                {#each Array(6) as _, tile (tile)}
                  <div class="skeleton aspect-square rounded-xl"></div>
                {/each}
              </div>
            {:else}
              <div class="mt-4 grid gap-2">
                {#each [0, 1, 2] as row (row)}
                  <div class="skeleton h-14 rounded-xl"></div>
                {/each}
              </div>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  </div>
{:else if status !== "ready"}
  <div
    class="content-card-inset flex min-h-48 flex-col items-center justify-center gap-3 rounded-2xl border border-(--archive-border-subtle) p-6 text-center"
    role="status"
  >
    <Icon
      icon={status === "error" ? "mdi:alert-circle-outline" : "mdi:map-search-outline"}
      class="size-8 {status === 'error' ? 'text-error' : 'text-(--archive-text-muted)'}"
      aria-hidden="true"
    />
    <p>{status === "error" ? errorLabel : notFoundLabel}</p>
  </div>
{/if}
