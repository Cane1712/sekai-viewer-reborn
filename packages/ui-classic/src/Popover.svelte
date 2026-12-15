<!-- MUI Popover: the point `anchorOrigin` names on the anchor meets the point `transformOrigin`
     names on the paper, kept inside the viewport. An outside press or Escape closes it; focus
     stays in the paper and returns on close. -->
<script lang="ts" module>
  export type ClassicPopoverOrigin = {
    vertical: "top" | "center" | "bottom";
    horizontal: "left" | "center" | "right";
  };
</script>

<script lang="ts">
  import type { Snippet } from "svelte";
  import { tick } from "svelte";
  import { focusTrap, portal } from "./dom";

  type Props = {
    open: boolean;
    /** The element the paper is anchored to. */
    anchor: HTMLElement | null;
    onclose: () => void;
    anchorOrigin?: ClassicPopoverOrigin;
    transformOrigin?: ClassicPopoverOrigin;
    /** Smallest gap kept to the viewport edges (MUI `marginThreshold`). */
    marginThreshold?: number;
    /** Selector of the element focused on open; the first focusable one otherwise. */
    initialFocus?: string;
    ariaLabel?: string;
    ariaLabelledby?: string;
    id?: string;
    /** Classes for the paper. */
    class?: string;
    children: Snippet;
  };

  let {
    open,
    anchor,
    onclose,
    anchorOrigin = { vertical: "top", horizontal: "left" },
    transformOrigin = { vertical: "top", horizontal: "left" },
    marginThreshold = 16,
    initialFocus,
    ariaLabel,
    ariaLabelledby,
    id,
    class: className = "",
    children
  }: Props = $props();

  let paper = $state<HTMLElement | null>(null);
  let position = $state({ top: 0, left: 0 });
  let origin = $state("0px 0px");

  const fraction = (value: string): number =>
    value === "center" ? 0.5 : value === "bottom" || value === "right" ? 1 : 0;

  const place = (): void => {
    if (!paper || !anchor) return;
    const rect = anchor.getBoundingClientRect();
    const width = paper.offsetWidth;
    const height = paper.offsetHeight;
    const offsetX = width * fraction(transformOrigin.horizontal);
    const offsetY = height * fraction(transformOrigin.vertical);
    let top = rect.top + rect.height * fraction(anchorOrigin.vertical) - offsetY;
    let left = rect.left + rect.width * fraction(anchorOrigin.horizontal) - offsetX;
    let originX = offsetX;
    let originY = offsetY;
    const maxTop = window.innerHeight - height - marginThreshold;
    const maxLeft = window.innerWidth - width - marginThreshold;
    if (top < marginThreshold) {
      originY -= marginThreshold - top;
      top = marginThreshold;
    } else if (top > maxTop && maxTop >= marginThreshold) {
      originY += top - maxTop;
      top = maxTop;
    }
    if (left < marginThreshold) {
      originX -= marginThreshold - left;
      left = marginThreshold;
    } else if (left > maxLeft && maxLeft >= marginThreshold) {
      originX += left - maxLeft;
      left = maxLeft;
    }
    position = { top, left };
    origin = `${originX}px ${originY}px`;
  };

  $effect(() => {
    if (!open || !paper) return;
    place();
    void tick().then(place);
    const onResize = () => place();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  });

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    event.stopPropagation();
    onclose();
  };
</script>

{#if open}
  <div class="cv-modal cv-popover" use:portal>
    <div
      class="cv-backdrop cv-backdrop--invisible"
      role="presentation"
      onclick={() => onclose()}
    ></div>
    <div
      bind:this={paper}
      {id}
      class={["cv-paper", "cv-elevation-8", "cv-popover__paper", className]}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      aria-labelledby={ariaLabelledby}
      tabindex="-1"
      style:top={`${position.top}px`}
      style:left={`${position.left}px`}
      style:transform-origin={origin}
      use:focusTrap={{ initialFocus }}
      onkeydown={onKeydown}
    >
      {@render children()}
    </div>
  </div>
{/if}
