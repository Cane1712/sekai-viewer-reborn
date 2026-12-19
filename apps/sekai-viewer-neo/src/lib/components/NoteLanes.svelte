<script lang="ts">
  // Lanes with notes falling down them (DESIGN.md › Motion): a background for heroes and empty
  // states. The notes pause while the lanes are off screen.
  import type { Snippet } from "svelte";

  let { class: className = "", children }: { class?: string; children?: Snippet } = $props();

  // Fixed lanes, speeds and offsets, so the server and the browser render the same notes.
  const notes = [
    { lane: 1, fall: 2.4, delay: -0.3, now: false },
    { lane: 4, fall: 2.0, delay: -1.1, now: false },
    { lane: 2, fall: 2.8, delay: -1.9, now: true },
    { lane: 6, fall: 2.2, delay: -0.7, now: false },
    { lane: 0, fall: 2.6, delay: -2.2, now: false },
    { lane: 5, fall: 2.1, delay: -1.5, now: false },
    { lane: 3, fall: 2.5, delay: -0.1, now: false },
    { lane: 8, fall: 2.3, delay: -1.3, now: false }
  ];

  let paused = $state(true);
  let height = $state(240);

  const watch = (node: HTMLElement) => {
    const observer = new IntersectionObserver(([entry]) => {
      paused = !entry.isIntersecting;
    });
    observer.observe(node);
    return { destroy: () => observer.disconnect() };
  };
</script>

<div
  use:watch
  bind:clientHeight={height}
  data-paused={paused ? "" : undefined}
  class={["lanes relative overflow-hidden", className]}
  style:--lane-h={`${height}px`}
>
  <div class="pointer-events-none absolute inset-0" aria-hidden="true">
    {#each notes as note, index (index)}
      <span
        class="note"
        style:left={`${note.lane * 48 + 6}px`}
        style:background={note.now ? "var(--now)" : "var(--hi)"}
        style:--fall={`${note.fall}s`}
        style:--delay={`${note.delay}s`}
      ></span>
    {/each}
    <span class="absolute inset-x-0 bottom-6 h-0.5 bg-hi/40"></span>
  </div>
  {@render children?.()}
</div>
