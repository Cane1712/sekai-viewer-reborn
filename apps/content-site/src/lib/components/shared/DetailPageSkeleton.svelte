<script lang="ts">
  import { page } from "$app/state";
  import { TabRowSkeleton } from "@platform/ui-shell";
  import { tCommon } from "#lib/i18n/runtime.js";
  import {
    STAGE_BACKDROP_CLASS,
    STAGE_CARD_CLASS,
    STAGE_CONTENT_ART_CLASS,
    STAGE_CONTENT_CLASS,
    STAGE_CONTENT_JACKET_CLASS,
    STAGE_CONTENT_MEDIA_CLASS,
    STAGE_JACKET_CLASS,
    STAGE_SCRIM_CLASS
  } from "#lib/styles/stage-card.js";

  type DetailSkeletonKind = "card" | "event" | "music" | "gacha" | "virtual-live";

  let { kind }: { kind: DetailSkeletonKind } = $props();

  // Tabs each page shows below its hero; the gacha Description tab only appears when the
  // gacha has text, so its skeleton shows the common two.
  const TAB_COUNTS: Partial<Record<DetailSkeletonKind, number>> = { event: 4, card: 4, gacha: 2 };
  const tabCount = $derived(TAB_COUNTS[kind] ?? 0);

  const loadingLabel = $derived(
    tCommon(String(page.data.uiLocale ?? ""), "detailLoading", "Loading details...")
  );
</script>

<div role="status" aria-busy="true" aria-label={loadingLabel}>
  {#if kind === "gacha" || kind === "event" || kind === "card"}
    <!-- Gacha, event, and card detail: hero, tab row, then the two Overview columns. -->
    <div class="flex flex-col gap-4">
      <!-- The stage: art behind the text column from md, above it on phones. -->
      <div aria-hidden="true" class={STAGE_CARD_CLASS} data-testid="detail-skeleton-stage">
        <div class={STAGE_BACKDROP_CLASS}>
          <div class="skeleton absolute inset-0 rounded-none"></div>
          <div class={STAGE_SCRIM_CLASS}></div>
        </div>
        <div class={`${STAGE_CONTENT_CLASS} ${STAGE_CONTENT_ART_CLASS}`}>
          {#if kind === "card"}
            <!-- The framed thumbnail with the id and type badges. -->
            <div class="flex items-center gap-3 md:gap-4">
              <div class="skeleton size-20 shrink-0 rounded-xl md:size-24"></div>
              <div class="skeleton h-5 w-24 rounded-full"></div>
            </div>
            <div class="skeleton h-8 w-3/4 rounded"></div>
            <div class="skeleton h-11 w-1/2 rounded"></div>
            <div class="flex gap-2">
              <div class="skeleton h-8 w-20 rounded-full"></div>
              <div class="skeleton h-8 w-20 rounded-full"></div>
              <div class="skeleton h-8 w-28 rounded-full"></div>
            </div>
            <!-- The normal/trained switch. -->
            <div class="skeleton mt-1 h-13 w-full max-w-80 rounded-xl md:mt-auto"></div>
          {:else}
            <!-- The logo, status chip, title, period, and countdown. -->
            <div class="skeleton aspect-2/1 w-52 max-w-[78%] rounded-xl md:w-75"></div>
            <div class="skeleton h-5 w-24 rounded-full"></div>
            <div class="skeleton h-8 w-3/4 rounded"></div>
            <div class="skeleton h-4 w-1/2 rounded"></div>
            <div class="skeleton mt-2 h-14 w-64 rounded-xl md:mt-auto"></div>
          {/if}
        </div>
      </div>
      <TabRowSkeleton count={tabCount} />
      <div
        aria-hidden="true"
        class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start"
      >
        <div class="flex min-w-0 flex-col gap-4">
          <div class="card content-card-shell shadow-sm">
            <div class="card-body gap-4 p-3 sm:p-5">
              <div class="skeleton h-4 w-28 rounded"></div>
              {#if kind === "card"}
                <!-- Skill level control, effects, and description. -->
                <div class="skeleton h-20 rounded-xl"></div>
                <div class="skeleton h-16 rounded-xl"></div>
                <div class="skeleton h-16 rounded-xl"></div>
              {:else if kind === "event"}
                <!-- Bonus character rows, then the rarity bonus table. -->
                <div class="grid gap-2 sm:grid-cols-2">
                  {#each Array(6) as _, index (index)}
                    <div class="skeleton h-18 rounded-xl"></div>
                  {/each}
                </div>
                <div class="skeleton h-4 w-28 rounded"></div>
                <div class="skeleton h-36 rounded-xl"></div>
              {:else}
                <!-- Pick-up cards: square thumbnails with the name and weight below. -->
                <div class="grid grid-cols-3 gap-x-2.5 gap-y-3 sm:grid-cols-4 md:grid-cols-6">
                  {#each Array(6) as _, index (index)}
                    <div class="flex flex-col gap-1.5">
                      <div class="skeleton aspect-square rounded-lg"></div>
                      <div class="skeleton mx-auto h-3 w-4/5 rounded"></div>
                      <div class="skeleton mx-auto h-3 w-1/2 rounded"></div>
                    </div>
                  {/each}
                </div>
              {/if}
            </div>
          </div>
          {#if kind === "gacha"}
            <!-- From lg the costs sit here, under the pick-up, with their tiers in two columns. -->
            <div class="card hidden content-card-shell shadow-sm lg:flex">
              <div class="card-body gap-4 p-3 sm:p-5">
                <div class="skeleton h-4 w-24 rounded"></div>
                <div class="grid grid-cols-2 gap-2.5">
                  {#each Array(2) as _, index (index)}
                    <div class="skeleton h-12 rounded-xl"></div>
                  {/each}
                </div>
              </div>
            </div>
            <!-- Summary. -->
            <div class="card content-card-shell shadow-sm">
              <div class="card-body gap-3 p-3 sm:p-5">
                <div class="skeleton h-4 w-24 rounded"></div>
                <div class="skeleton h-20 rounded-xl"></div>
              </div>
            </div>
          {/if}
        </div>
        <div class="flex min-w-0 flex-col gap-4">
          {#if kind === "gacha"}
            <!-- Rarity rates (one bar per rarity), then the costs below lg. -->
            <div class="card content-card-shell shadow-sm">
              <div class="card-body gap-4 p-3 sm:p-5">
                <div class="skeleton h-4 w-28 rounded"></div>
                <div class="content-card-inset space-y-3 rounded-xl p-3 sm:px-4">
                  {#each Array(3) as _, index (index)}
                    <div
                      class="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_auto] items-center gap-3"
                    >
                      <div class="skeleton h-4 w-16 rounded"></div>
                      <div class="skeleton h-2 rounded-full"></div>
                      <div class="skeleton h-4 w-12 rounded"></div>
                    </div>
                  {/each}
                </div>
              </div>
            </div>
            <div class="card content-card-shell shadow-sm lg:hidden">
              <div class="card-body gap-4 p-3 sm:p-5">
                <div class="skeleton h-4 w-24 rounded"></div>
                {#each Array(2) as _, index (index)}
                  <div class="skeleton h-12 rounded-xl"></div>
                {/each}
              </div>
            </div>
          {/if}
          <!-- The info card: labelled rows on the inset surface (compact lines from lg on gacha). -->
          <div class="card content-card-shell shadow-sm">
            <div class="card-body gap-4 p-3 sm:p-5">
              <div class="skeleton h-4 w-24 rounded"></div>
              <div class={kind === "gacha" ? "space-y-2 lg:space-y-1.5" : "space-y-2"}>
                {#each Array(kind === "card" ? 3 : 4) as _, index (index)}
                  <div class={`skeleton h-16 rounded-xl ${kind === "gacha" ? "lg:h-9" : ""}`}></div>
                {/each}
              </div>
            </div>
          </div>
          {#if kind === "event"}
            <!-- The BGM player, then the event's virtual live. -->
            <div class="card content-card-shell shadow-sm">
              <div class="card-body gap-4 p-3 sm:p-5">
                <div class="skeleton h-4 w-24 rounded"></div>
                <div class="skeleton h-24 rounded-[1.75rem] sm:h-28"></div>
              </div>
            </div>
            <div class="card content-card-shell shadow-sm">
              <div class="card-body gap-2 p-3 sm:p-4">
                <div class="skeleton h-4 w-28 rounded"></div>
                <div class="skeleton h-24 rounded-xl"></div>
              </div>
            </div>
          {/if}
        </div>
      </div>
    </div>
  {:else if kind === "music"}
    <!-- Music detail: hero with the square jacket, the player, then difficulties beside the info card. -->
    <div class="flex flex-col gap-4">
      <div aria-hidden="true" class={STAGE_CARD_CLASS} data-testid="detail-skeleton-stage">
        <div class={STAGE_CONTENT_JACKET_CLASS}>
          <div class={`skeleton rounded-2xl ${STAGE_JACKET_CLASS}`}></div>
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
    <!-- Virtual live detail: the stage card without a backdrop (the banner at its own size and the
         fact tiles), then the two columns. -->
    <div class="flex flex-col gap-4">
      <div aria-hidden="true" class={STAGE_CARD_CLASS} data-testid="detail-skeleton-stage">
        <div class={STAGE_CONTENT_MEDIA_CLASS}>
          <div class="skeleton aspect-33/10 w-full max-w-198 rounded-xl"></div>
          <div class="flex flex-col gap-3">
            <div class="flex gap-1.5">
              <div class="skeleton h-5 w-20 rounded-full"></div>
              <div class="skeleton h-5 w-16 rounded-full"></div>
              <div class="skeleton h-5 w-12 rounded-full"></div>
            </div>
            <div class="skeleton h-8 w-3/4 rounded"></div>
            <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {#each Array(2) as _, index (index)}
                <div class="skeleton h-14 rounded-xl"></div>
              {/each}
            </div>
          </div>
        </div>
      </div>
      <div
        aria-hidden="true"
        class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start"
      >
        <div class="card content-card-shell shadow-sm">
          <div class="card-body gap-4 p-4 sm:p-5">
            <div class="skeleton h-5 w-40 rounded"></div>
            <div class="grid gap-2.5 sm:grid-cols-2">
              <div class="skeleton h-16 rounded-xl"></div>
              <div class="skeleton h-16 rounded-xl"></div>
            </div>
            {#each Array(3) as _, index (index)}
              <div class="flex flex-wrap gap-1.5">
                {#each Array(6) as _, chipIndex (chipIndex)}
                  <div class="skeleton h-9 w-16 rounded-lg"></div>
                {/each}
              </div>
            {/each}
          </div>
        </div>
        <div class="card content-card-shell shadow-sm">
          <div class="card-body gap-4 p-4 sm:p-5">
            <div class="skeleton h-5 w-28 rounded"></div>
            <div class="flex flex-wrap gap-2.5">
              {#each Array(5) as _, index (index)}
                <div class="skeleton size-12 rounded-full"></div>
              {/each}
            </div>
          </div>
        </div>
      </div>
    </div>
  {/if}
</div>
