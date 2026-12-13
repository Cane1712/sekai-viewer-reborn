<script lang="ts">
  import { panelClass } from "./picker-styles";

  /**
   * First-load placeholder of the unit, character, area talk, and special story pickers: the
   * loaded list's shape in skeleton blocks, hidden from assistive technology, while the
   * status names the load.
   */
  let {
    storyType,
    text
  }: {
    /** The event and card pickers draw their own list placeholders. */
    storyType: string;
    text: string;
  } = $props();
</script>

<div>
  <p role="status" class="sr-only">{text}</p>
  <div
    class="flex min-w-0 flex-col gap-4"
    aria-busy="true"
    aria-hidden="true"
    data-picker-skeleton={storyType}
  >
    {#if storyType === "unit"}
      <!-- Unit chips, the unit heading, then episode rows (thumbnail, title, arrow). -->
      <div class="flex gap-2 overflow-hidden pb-1">
        {#each Array.from({ length: 6 }, (_, index) => index) as index (index)}
          <div class="skeleton h-13 w-40 shrink-0 rounded-lg"></div>
        {/each}
      </div>
      <div class="skeleton h-7 w-48 rounded"></div>
      <div class="grid gap-2.5 md:grid-cols-2">
        {#each Array.from({ length: 8 }, (_, index) => index) as index (index)}
          <div
            class={`grid min-h-16 grid-cols-[6rem_minmax(0,1fr)_auto] items-center gap-3.5 p-2 sm:grid-cols-[7.5rem_minmax(0,1fr)_auto] ${panelClass}`}
          >
            <div class="skeleton aspect-280/144 w-full rounded-lg"></div>
            <div class="skeleton h-5 w-3/4 rounded"></div>
            <!-- The row's trailing arrow. -->
            <div class="me-2 size-5"></div>
          </div>
        {/each}
      </div>
    {:else if storyType === "character"}
      <!-- A unit heading, then character tiles (round avatar above the name). -->
      <div class="skeleton h-7 w-48 rounded"></div>
      <div class="grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
        {#each Array.from({ length: 6 }, (_, index) => index) as index (index)}
          <div class={`flex flex-col items-center gap-2 px-3 py-4 ${panelClass}`}>
            <div class="skeleton size-16 rounded-full"></div>
            <div class="skeleton h-5 w-3/4 rounded"></div>
          </div>
        {/each}
      </div>
    {:else if storyType === "area-talk"}
      <!-- Area tiles, the area heading, then talk rows (cast avatars and the title). -->
      <div class="flex gap-2.5 overflow-hidden pb-1">
        {#each Array.from({ length: 6 }, (_, index) => index) as index (index)}
          <div class={`w-33 shrink-0 overflow-hidden ${panelClass}`}>
            <div class="skeleton aspect-16/10 w-full rounded-none"></div>
            <div class="space-y-1.5 px-2.5 py-2">
              <div class="skeleton h-4 w-3/4 rounded"></div>
              <div class="skeleton h-3 w-1/2 rounded"></div>
            </div>
          </div>
        {/each}
      </div>
      <div class="skeleton h-7 w-48 rounded"></div>
      <div class="grid gap-2.5 md:grid-cols-2">
        {#each Array.from({ length: 8 }, (_, index) => index) as index (index)}
          <div
            class={`grid min-h-14 grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3.5 px-3.5 py-2 ${panelClass}`}
          >
            <div class="flex -space-x-2.5">
              <div class="skeleton size-9 rounded-full"></div>
              <div class="skeleton size-9 rounded-full"></div>
            </div>
            <div class="skeleton h-5 w-3/4 rounded"></div>
            <!-- The talk's trailing `#id`. -->
            <div class="skeleton h-3 w-10 rounded"></div>
          </div>
        {/each}
      </div>
    {:else}
      <!-- Story rows: the thumbnail beside the title and episode count. -->
      <div class="grid gap-2.5">
        {#each Array.from({ length: 8 }, (_, index) => index) as index (index)}
          <div
            class={`grid min-h-16 grid-cols-[4rem_minmax(0,1fr)_auto] items-center gap-3.5 p-2 pe-3.5 sm:grid-cols-[6rem_minmax(0,1fr)_auto] ${panelClass}`}
          >
            <div class="skeleton aspect-280/144 w-full rounded-lg"></div>
            <div class="space-y-1.5">
              <div class="skeleton h-5 w-1/2 rounded"></div>
              <div class="skeleton h-3 w-16 rounded"></div>
            </div>
            <!-- The row's trailing chevron. -->
            <div class="size-5"></div>
          </div>
        {/each}
      </div>
    {/if}
  </div>
</div>
