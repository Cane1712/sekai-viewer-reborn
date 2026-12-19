<script lang="ts">
  // A content layer that is still loading (DESIGN.md › Layers): the layer is already open, and its
  // body shows the page-change effect the visitor chose. With the panel wipe, a panel carrying
  // the layer's name fills the body, its stripes running, and sweeps off once the content is in;
  // otherwise the thin running bar sits along the top of the body.
  import { untrack } from "svelte";
  import { prefs } from "#lib/prefs/prefs.svelte.js";

  let { loading, label }: { loading: boolean; label: string } = $props();

  const wipe = $derived(!prefs.reducedMotion && prefs.fx.page === "wipe");
  // "hold" while loading; "exit" once the content is in, until the panel has swept off. Even
  // content that is in at once keeps the panel (or the bar) up for a moment: it never flashes.
  const MIN_HOLD_MS = 400;
  let phase = $state<"hold" | "exit" | null>(null);
  let heldSince = 0;
  let anchor = $state<HTMLElement>();

  // The content's own entrance (rising blocks) waits under the panel, as under the page wipe.
  $effect(() => {
    const body = anchor?.parentElement;
    if (!body) return;
    body.toggleAttribute("data-loading-cover", phase === "hold" && wipe);
    return () => body.removeAttribute("data-loading-cover");
  });
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    const done = !loading;
    const fade = wipe;
    untrack(() => {
      clearTimeout(timer);
      if (!done) {
        if (phase !== "hold") heldSince = performance.now();
        phase = "hold";
        return;
      }
      if (phase !== "hold") return;
      const leave = (): void => {
        phase = fade ? "exit" : null;
      };
      const left = MIN_HOLD_MS * prefs.scale - (performance.now() - heldSince);
      if (left <= 0) leave();
      else timer = setTimeout(leave, left);
    });
    return () => clearTimeout(timer);
  });
</script>

<span hidden bind:this={anchor}></span>

{#if phase !== null && wipe}
  <div
    class={[
      "wipe wipe-layer absolute inset-0 z-2 overflow-hidden",
      phase === "exit" && "pointer-events-none"
    ]}
    data-phase={phase}
    aria-hidden="true"
  >
    <div
      class="wipe-panel"
      onanimationend={(event) => {
        if (event.animationName === "wipe-out" && phase === "exit") phase = null;
      }}
    >
      <span class="wipe-stripes"></span>
      <span class="wipe-body">
        <span class="wipe-label">{label}</span>
        <span class="wipe-wait"></span>
      </span>
    </div>
  </div>
{:else if phase === "hold"}
  <div
    class="nav-progress pointer-events-none absolute inset-x-0 top-0 z-2 h-0.75"
    aria-hidden="true"
  ></div>
{/if}
