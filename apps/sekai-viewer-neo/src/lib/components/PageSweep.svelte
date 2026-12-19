<script lang="ts">
  // The page-change wipe (DESIGN.md › Motion): a chamfered teal panel carrying the destination's
  // name covers the content area as soon as a navigation starts, holds while the next page loads
  // (its stripes run and a bar under the name sweeps when that takes a while), and sweeps off
  // once the new page is in place. The timeline is PageSweepTimeline; the page swap under it is
  // a view transition in which the panel keeps its place.
  import type { SweepView } from "#lib/motion/page-sweep.svelte.js";

  let { sweep }: { sweep: SweepView | null } = $props();

  // The new page's own entrance (rising blocks) waits until the panel starts to leave.
  $effect(() => {
    const covering = sweep !== null && sweep.phase !== "exit";
    document.documentElement.toggleAttribute("data-sweep-cover", covering);
  });
</script>

{#if sweep}
  {#key sweep.id}
    <div
      class={[
        "wipe fixed inset-x-0 top-0 bottom-(--dock-space) z-35 overflow-hidden lg:top-(--shell-top) lg:bottom-0 lg:left-(--shell-left)",
        sweep.phase === "exit" && "pointer-events-none"
      ]}
      data-phase={sweep.phase}
      data-dir={sweep.dir}
      aria-hidden="true"
    >
      <div class="wipe-panel">
        <span class="wipe-stripes"></span>
        <span class="wipe-body">
          <span class="wipe-label">{sweep.label}</span>
          <span class="wipe-wait"></span>
        </span>
      </div>
    </div>
  {/key}
{/if}
