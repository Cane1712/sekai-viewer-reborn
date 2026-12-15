<!-- MUI Collapse: animates the height of its content between 0 and auto. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { tick, untrack } from "svelte";
  import { prefersReducedMotion } from "./dom";

  type Props = {
    open: boolean;
    /** Removes the content from the DOM while closed (MUI `unmountOnExit`). */
    unmountOnExit?: boolean;
    /** Transition length in ms; `auto` scales with the height, as MUI does. */
    duration?: number | "auto";
    id?: string;
    class?: string;
    role?: string;
    ariaLabelledby?: string;
    children?: Snippet;
  };

  let {
    open,
    unmountOnExit = false,
    duration = "auto",
    id,
    class: className = "",
    role,
    ariaLabelledby,
    children
  }: Props = $props();

  // The server and the first client render use the initial state; later changes animate.
  const initiallyOpen = untrack(() => open);
  const initialStyle = initiallyOpen ? undefined : "height: 0px; visibility: hidden";
  let mounted = $state(untrack(() => open || !unmountOnExit));
  let element: HTMLElement | null = null;
  let previous = initiallyOpen;
  let run = 0;

  const autoDuration = (pixels: number): number => {
    const ratio = pixels / 36;
    return Math.round((4 + 15 * ratio ** 0.25 + ratio / 5) * 10);
  };

  const animate = async (opening: boolean): Promise<void> => {
    const token = ++run;
    if (opening) {
      mounted = true;
      await tick();
    }
    const node = element;
    if (!node || token !== run) return;
    const reduce = prefersReducedMotion();
    node.style.visibility = "";
    const from = opening ? 0 : node.getBoundingClientRect().height;
    const to = opening ? node.scrollHeight : 0;
    const ms = reduce ? 0 : duration === "auto" ? autoDuration(Math.max(from, to)) : duration;
    let done = false;
    const finish = () => {
      if (done || token !== run) return;
      done = true;
      if (opening) {
        node.style.height = "";
      } else {
        node.style.visibility = "hidden";
        if (unmountOnExit) mounted = false;
      }
    };
    node.style.transitionDuration = `${ms}ms`;
    node.style.height = `${from}px`;
    // Read layout so the start height applies before the end height.
    void node.offsetHeight;
    node.style.height = `${to}px`;
    if (ms === 0) {
      finish();
      return;
    }
    const onEnd = (event: TransitionEvent) => {
      if (event.target !== node || event.propertyName !== "height") return;
      node.removeEventListener("transitionend", onEnd);
      finish();
    };
    node.addEventListener("transitionend", onEnd);
    // `transitionend` does not fire in a background tab (or when the transition is cut short),
    // which would leave the fixed height in place; a timer finishes the transition anyway.
    setTimeout(() => {
      node.removeEventListener("transitionend", onEnd);
      finish();
    }, ms + 50);
  };

  $effect(() => {
    const next = open;
    if (next === previous) return;
    previous = next;
    void animate(next);
  });
</script>

<div
  bind:this={element}
  {id}
  {role}
  aria-labelledby={ariaLabelledby}
  class={["cv-collapse", className]}
  style={initialStyle}
>
  {#if mounted}
    {@render children?.()}
  {/if}
</div>
