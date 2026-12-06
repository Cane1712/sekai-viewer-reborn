<script lang="ts">
  import { page } from "$app/state";
  import { tCommon } from "#lib/i18n/runtime.js";

  type DetailSkeletonKind = "card" | "event" | "music" | "gacha" | "virtual-live";

  let { kind }: { kind: DetailSkeletonKind } = $props();

  const infoRowCount = $derived(kind === "virtual-live" ? 7 : 5);
  const loadingLabel = $derived(
    tCommon(String(page.data.uiLocale ?? ""), "detailLoading", "Loading details...")
  );
</script>

<div role="status" aria-busy="true" aria-label={loadingLabel}>
  {#if kind === "gacha" || kind === "event" || kind === "card"}
    <!-- Gacha, event, and card detail: hero, tab row, then the two Overview columns. -->
    <div class="flex flex-col gap-4">
      <div aria-hidden="true" class="card content-card-shell shadow-sm">
        <div
          class={`grid gap-4 p-3 sm:p-5 lg:items-center lg:gap-6 ${kind === "card" ? "lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" : "lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]"}`}
        >
          {#if kind === "card"}
            <!-- The normal/trained switch, the framed 16:9 art, and the gallery button. -->
            <div class="flex flex-col gap-3">
              <div class="skeleton h-13 w-full rounded-xl"></div>
              <div class="skeleton aspect-video w-full rounded-xl"></div>
              <div class="skeleton ms-auto h-11 w-32 rounded-lg"></div>
            </div>
          {:else}
            <div class="skeleton aspect-488/208 w-full max-w-122 rounded-xl"></div>
          {/if}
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
            {#if kind === "card"}
              <!-- Skill level control, effects, and description. -->
              <div class="skeleton h-20 rounded-xl"></div>
              <div class="skeleton h-16 rounded-xl"></div>
              <div class="skeleton h-16 rounded-xl"></div>
            {:else if kind === "event"}
              <!-- Bonus character rows. -->
              <div class="grid gap-2 sm:grid-cols-2">
                {#each Array(6) as _, index (index)}
                  <div class="skeleton h-16 rounded-xl"></div>
                {/each}
              </div>
            {:else}
              <div class="grid grid-cols-3 gap-2.5 sm:grid-cols-4 md:grid-cols-6">
                {#each Array(6) as _, index (index)}
                  <div class="skeleton aspect-square rounded-lg"></div>
                {/each}
              </div>
            {/if}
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
  {:else if kind === "music"}
    <!-- Music detail: hero with the square jacket, the player, then difficulties beside the info card. -->
    <div class="flex flex-col gap-4">
      <div aria-hidden="true" class="card content-card-shell shadow-sm">
        <div
          class="grid grid-cols-[7rem_minmax(0,1fr)] items-center gap-4 p-3 sm:grid-cols-[10rem_minmax(0,1fr)] sm:p-5 lg:grid-cols-[14rem_minmax(0,1fr)] lg:items-end lg:gap-6"
        >
          <div class="skeleton aspect-square w-full rounded-2xl"></div>
          <div class="flex flex-col gap-3">
            <div class="flex gap-1.5">
              <div class="skeleton h-5 w-20 rounded-full"></div>
              <div class="skeleton h-5 w-12 rounded-full"></div>
            </div>
            <div class="skeleton h-8 w-3/4 rounded"></div>
            <div class="skeleton h-4 w-2/3 rounded"></div>
          </div>
        </div>
      </div>
      <div aria-hidden="true" class="card content-card-shell shadow-sm">
        <div class="card-body gap-3 p-3 sm:p-4">
          <div class="flex h-14 items-center justify-between gap-3">
            <div class="skeleton h-5 w-24 rounded"></div>
            <div class="skeleton h-11 w-52 rounded-lg"></div>
          </div>
          <div class="skeleton h-14 w-full rounded-xl opacity-70"></div>
          <div class="skeleton h-24 w-full rounded-xl"></div>
        </div>
      </div>
      <div
        aria-hidden="true"
        class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start"
      >
        <div class="card content-card-shell shadow-sm">
          <div class="card-body gap-3 p-3 sm:p-5">
            <div class="skeleton h-3 w-28 rounded"></div>
            {#each Array(5) as _, index (index)}
              <div class="flex h-12 items-center gap-3">
                <div class="skeleton h-3 w-16 rounded"></div>
                <div class="skeleton h-8 w-12 rounded-lg"></div>
                <div class="skeleton h-1.5 flex-1 rounded-full"></div>
                <div class="skeleton h-4 w-20 rounded"></div>
              </div>
            {/each}
          </div>
        </div>
        <div class="card content-card-shell shadow-sm">
          <div class="card-body gap-4 p-3 sm:p-5">
            <div class="skeleton h-3 w-24 rounded"></div>
            {#each Array(6) as _, index (index)}
              <div class="content-card-inset rounded-xl p-3 sm:px-4">
                <div class="skeleton h-3 w-20 rounded"></div>
                <div class="skeleton mt-2 h-4 w-2/3 rounded"></div>
              </div>
            {/each}
          </div>
        </div>
      </div>
    </div>
  {:else}
    <div
      aria-hidden="true"
      class="grid grid-cols-1 gap-4 md:grid-cols-[minmax(0,min(33%,400px))_minmax(0,1fr)] md:items-start"
    >
      <div class="flex min-w-0 flex-col gap-4">
        <article class="card content-card-shell overflow-hidden shadow-sm">
          <div class="card-body gap-3 p-3 sm:gap-4 sm:p-5">
            <div class="skeleton aspect-16/7 w-full rounded-2xl"></div>
          </div>
        </article>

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
      </div>

      <div class="flex min-w-0 flex-col gap-4">
        {#each Array(2) as _, cardIndex (cardIndex)}
          <article class="card content-card-shell shadow-sm">
            <div class="card-body gap-4 p-3 sm:p-5">
              <div class="flex items-center gap-2">
                <div class="skeleton size-4 rounded"></div>
                <div class="skeleton h-3 w-28 rounded"></div>
              </div>

              <div class="grid gap-3 sm:grid-cols-2">
                {#each Array(cardIndex === 0 ? 4 : 2) as _, index (index)}
                  <div class="content-card-inset rounded-xl p-3 sm:p-4">
                    <div class="skeleton h-3 w-20 rounded"></div>
                    <div class="skeleton mt-3 h-6 w-2/3 rounded"></div>
                    <div class="skeleton mt-2 h-3 w-full rounded"></div>
                  </div>
                {/each}
              </div>
            </div>
          </article>
        {/each}
      </div>
    </div>
  {/if}
</div>
