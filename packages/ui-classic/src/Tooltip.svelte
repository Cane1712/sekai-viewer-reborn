<!-- MUI Tooltip: a short label shown on hover, focus or long press of its child. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { portal } from "./dom";

  type Props = {
    title: string;
    placement?: "top" | "bottom" | "left" | "right";
    /** Delay before showing on hover, in ms (MUI default 100). */
    enterDelay?: number;
    /** Renders the anchor as `display: block` instead of inline. */
    block?: boolean;
    /** The element the tooltip describes; it should be focusable when it is interactive. */
    children: Snippet;
  };

  let { title, placement = "bottom", enterDelay = 100, block = false, children }: Props = $props();

  const id = $props.id();
  let anchor = $state<HTMLElement | null>(null);
  let visible = $state(false);
  let position = $state({ top: 0, left: 0 });
  let tooltip = $state<HTMLElement | null>(null);
  let timer: ReturnType<typeof setTimeout> | undefined;

  const GAP = 14;

  const place = (): void => {
    if (!anchor || !tooltip) return;
    const target = (anchor.firstElementChild as HTMLElement | null) ?? anchor;
    const rect = target.getBoundingClientRect();
    const width = tooltip.offsetWidth;
    const height = tooltip.offsetHeight;
    let top = rect.bottom + GAP;
    let left = rect.left + rect.width / 2 - width / 2;
    if (placement === "top") top = rect.top - height - GAP;
    if (placement === "left" || placement === "right") {
      top = rect.top + rect.height / 2 - height / 2;
      left = placement === "left" ? rect.left - width - GAP : rect.right + GAP;
    }
    left = Math.min(Math.max(4, left), window.innerWidth - width - 4);
    top = Math.min(Math.max(4, top), window.innerHeight - height - 4);
    position = { top, left };
  };

  const show = (delay = enterDelay): void => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      visible = true;
    }, delay);
  };

  const hide = (): void => {
    clearTimeout(timer);
    visible = false;
  };

  $effect(() => {
    if (visible && tooltip) place();
  });

  $effect(() => () => clearTimeout(timer));
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === "Escape") hide();
  }}
  onscroll={() => {
    if (visible) hide();
  }}
/>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<span
  bind:this={anchor}
  class="cv-tooltip-anchor"
  style:display={block ? "block" : "inline-flex"}
  aria-describedby={visible ? id : undefined}
  onmouseenter={() => show()}
  onmouseleave={hide}
  onfocusin={() => show(0)}
  onfocusout={hide}
  ontouchstart={() => show(700)}
  ontouchend={() => {
    clearTimeout(timer);
    if (visible) setTimeout(hide, 1500);
  }}
>
  {@render children()}
</span>

{#if visible && title}
  <div
    bind:this={tooltip}
    use:portal
    {id}
    class="cv-tooltip"
    role="tooltip"
    style:top={`${position.top}px`}
    style:left={`${position.left}px`}
  >
    {title}
  </div>
{/if}
