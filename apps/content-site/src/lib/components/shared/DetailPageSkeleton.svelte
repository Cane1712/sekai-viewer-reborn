<script lang="ts">
  import { page } from "$app/state";
  import { tCommon } from "#lib/i18n/runtime.js";

  type DetailSkeletonKind = "card" | "event" | "music" | "gacha" | "virtual-live";

  let { kind }: { kind: DetailSkeletonKind } = $props();

  const isMusic = $derived(kind === "music");
  const usesTabs = $derived(kind === "card" || kind === "event");
  const infoRowCount = $derived(kind === "virtual-live" ? 7 : kind === "music" ? 6 : 5);
  const rightCardCount = $derived(kind === "event" ? 3 : 2);
  const mediaAspectClass = $derived(
    kind === "card" ? "aspect-21/10" : kind === "event" ? "aspect-5/2" : "aspect-16/7"
  );
  const loadingLabel = $derived(
    tCommon(String(page.data.uiLocale ?? ""), "detailLoading", "Loading details...")
  );
</script>

<div role="status" aria-busy="true" aria-label={loadingLabel}>
  {#if kind === "gacha"}
    <!-- Gacha detail: hero, tab row, then the two Overview columns. -->
    <div class="flex flex-col gap-4">
      <div aria-hidden="true" class="card content-card-shell shadow-sm">
        <div
          class="grid gap-4 p-3 sm:p-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-center lg:gap-6"
        >
          <div class="skeleton aspect-488/208 w-full max-w-122 rounded-xl"></div>
          <div class="flex flex-col gap-3">
            <div class="skeleton h-5 w-24 rounded-full"></div>
            <div class="skeleton h-8 w-3/4 rounded"></div>
            <div class="skeleton h-4 w-1/2 rounded"></div>
          </div>
        </div>
      </div>
      <div aria-hidden="true" class="flex h-11 gap-4 border-b border-(--archive-border-subtle)">
        <div class="skeleton my-3 h-5 w-20 rounded"></div>
        <div class="skeleton my-3 h-5 w-24 rounded opacity-70"></div>
        <div class="skeleton my-3 h-5 w-16 rounded opacity-50"></div>
      </div>
      <div
        aria-hidden="true"
        class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start"
      >
        <div class="card content-card-shell shadow-sm">
          <div class="card-body gap-4 p-3 sm:p-5">
            <div class="skeleton h-3 w-28 rounded"></div>
            <div class="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
              {#each Array(6) as _, index (index)}
                <div class="skeleton aspect-square rounded-lg"></div>
              {/each}
            </div>
          </div>
        </div>
        <div class="card content-card-shell shadow-sm">
          <div class="card-body gap-4 p-3 sm:p-5">
            <div class="skeleton h-3 w-28 rounded"></div>
            {#each Array(3) as _, index (index)}
              <div class="skeleton h-4 w-full rounded"></div>
            {/each}
          </div>
        </div>
      </div>
    </div>
  {:else}
    <div
      aria-hidden="true"
      class:md:grid-cols-[minmax(0,min(33%,400px))_minmax(0,1fr)]={!isMusic}
      class:lg:grid-cols-[minmax(0,min(33%,400px))_minmax(0,1fr)]={true}
      class="grid grid-cols-1 gap-4 md:items-start lg:items-start"
    >
      <div class="flex min-w-0 flex-col gap-4">
        {#if isMusic}
          <div class="skeleton aspect-square w-full rounded-2xl"></div>
        {:else}
          <article class="card content-card-shell overflow-hidden shadow-sm">
            <div class="card-body gap-3 p-3 sm:gap-4 sm:p-5">
              {#if usesTabs}
                <div class="flex h-9 gap-1 rounded-xl bg-base-200/70 p-1">
                  <div class="skeleton h-7 min-w-20 flex-1 rounded-lg"></div>
                  <div class="skeleton h-7 min-w-16 flex-1 rounded-lg opacity-70"></div>
                  {#if kind === "event"}
                    <div
                      class="skeleton hidden h-7 min-w-16 flex-1 rounded-lg opacity-50 sm:block"
                    ></div>
                  {/if}
                </div>
              {/if}
              <div class={`skeleton w-full rounded-2xl ${mediaAspectClass}`}></div>
            </div>
          </article>
        {/if}

        <article class="card content-card-shell shadow-sm">
          <div class="card-body gap-4 p-3 sm:p-5">
            <div class="flex items-center justify-between gap-4">
              <div class="flex items-center gap-2">
                <div class="skeleton size-4 rounded"></div>
                <div class="skeleton h-3 w-24 rounded"></div>
              </div>
              <div class="skeleton h-6 w-14 rounded-full"></div>
            </div>
            <div class="space-y-2">
              {#each Array(infoRowCount) as _, index (index)}
                <div class="content-card-inset rounded-xl p-3 sm:px-4">
                  <div class="skeleton h-3 w-20 rounded"></div>
                  <div
                    class={`skeleton mt-2 h-4 rounded ${index % 3 === 0 ? "w-2/3" : index % 3 === 1 ? "w-1/2" : "w-4/5"}`}
                  ></div>
                </div>
              {/each}
            </div>
          </div>
        </article>

        {#if kind === "event"}
          <article class="card content-card-shell shadow-sm">
            <div class="card-body gap-4 p-3 sm:p-5">
              <div class="flex items-center gap-2">
                <div class="skeleton size-4 rounded"></div>
                <div class="skeleton h-3 w-28 rounded"></div>
              </div>
              <div class="content-card-inset rounded-xl p-4">
                <div class="skeleton h-7 w-2/3 rounded"></div>
                <div class="skeleton mt-3 h-3 w-full rounded-full"></div>
              </div>
            </div>
          </article>
        {/if}
      </div>

      <div class="flex min-w-0 flex-col gap-4">
        {#each Array(rightCardCount) as _, cardIndex (cardIndex)}
          <article class="card content-card-shell shadow-sm">
            <div class="card-body gap-4 p-3 sm:p-5">
              <div class="flex items-center gap-2">
                <div class="skeleton size-4 rounded"></div>
                <div class="skeleton h-3 w-28 rounded"></div>
              </div>

              {#if kind === "music" && cardIndex === 0}
                <div class="content-card-inset space-y-3 rounded-xl p-4">
                  <div class="skeleton h-5 w-1/2 rounded"></div>
                  <div class="skeleton h-12 w-full rounded-xl"></div>
                  <div class="skeleton h-2 w-full rounded-full"></div>
                </div>
              {:else}
                <div class="grid gap-3 sm:grid-cols-2">
                  {#each Array(cardIndex === 0 ? 4 : 2) as _, index (index)}
                    <div class="content-card-inset rounded-xl p-3 sm:p-4">
                      <div class="skeleton h-3 w-20 rounded"></div>
                      <div class="skeleton mt-3 h-6 w-2/3 rounded"></div>
                      <div class="skeleton mt-2 h-3 w-full rounded"></div>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          </article>
        {/each}
      </div>
    </div>
  {/if}
</div>
