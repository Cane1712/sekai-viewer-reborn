<!-- A paper anchored above the middle of an element, over an invisible backdrop that closes it.
     The classic kit has no popover of its own. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { tick } from "svelte";
  import { focusTrap, portal } from "@platform/ui-classic";

  type Props = {
    open: boolean;
    anchor: HTMLElement | null;
    onclose: () => void;
    ariaLabel: string;
    children: Snippet;
  };

  let { open, anchor, onclose, ariaLabel, children }: Props = $props();

  const MARGIN = 16;
  let paper = $state<HTMLElement | null>(null);
  let position = $state({ top: 0, left: 0 });

  const place = (): void => {
    if (!paper || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const width = paper.offsetWidth;
    const height = paper.offsetHeight;
    let top = rect.top - height;
    // Not enough room above: open below the anchor instead, then keep it on screen.
    if (top < MARGIN) top = Math.min(rect.bottom, window.innerHeight - height - MARGIN);
    const left = rect.left + rect.width / 2 - width / 2;
    position = {
      top: Math.max(MARGIN, top),
      left: Math.min(Math.max(MARGIN, left), Math.max(MARGIN, window.innerWidth - width - MARGIN))
    };
  };

  $effect(() => {
    if (!open || !paper) return;
    void tick().then(place);
    const onResize = () => place();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  });

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onclose();
    }
  };
</script>

{#if open}
  <div class="cv-modal team-builder-popover" use:portal>
    <div class="cv-backdrop cv-backdrop--invisible" role="presentation" onclick={onclose}></div>
    <div
      bind:this={paper}
      class="cv-paper cv-elevation-8 team-builder-popover__paper"
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      tabindex="-1"
      style:top={`${position.top}px`}
      style:left={`${position.left}px`}
      use:focusTrap
      onkeydown={onKeydown}
    >
      {@render children()}
    </div>
  </div>
{/if}

<style>
  .team-builder-popover__paper {
    position: fixed;
    max-width: calc(100% - 32px);
    max-height: calc(100% - 32px);
    overflow-y: auto;
    outline: 0;
  }
</style>
