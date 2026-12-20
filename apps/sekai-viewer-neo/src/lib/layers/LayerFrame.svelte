<script lang="ts">
  import closeIcon from "@iconify-icons/mdi/close";
  import { onMount, type Snippet } from "svelte";
  import Icon from "#lib/components/Icon.svelte";
  import LayerLoading from "./LayerLoading.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { layerIn, layerOut } from "#lib/motion/layer-transition.js";
  import { dragOffsetFor, pullsSheet, shouldDismiss } from "./drag.js";
  import type { LayerPresentation } from "./layers.js";

  type Crumb = { readonly label: string; readonly depth: number };

  let {
    presentation,
    title,
    crumbs,
    depth,
    top,
    desktop,
    reduced,
    scale,
    onclose,
    oncrumb,
    loading = false,
    children
  }: {
    presentation: LayerPresentation;
    title: string;
    /** The way here: the page, then each layer below this one. */
    crumbs: readonly Crumb[];
    depth: number;
    /** This is the top layer; the ones below are covered and inert. */
    top: boolean;
    desktop: boolean;
    reduced: boolean;
    /** How much longer animations take (settings › Animation speed). */
    scale: number;
    onclose: () => void;
    oncrumb: (depth: number) => void;
    /** A content layer still loading its data: its body shows the loading effect. */
    loading?: boolean;
    children: Snippet;
  } = $props();

  const text = useText();
  const titleId = $props.id();
  let panel = $state<HTMLElement>();

  // ---- drag to dismiss (touch) ----
  // Narrow screens pull a layer down by its header. From lg a sheet stands at the right edge, so
  // a finger (a tablet in landscape) swipes it right instead; a mouse never drags it.
  // `startY`/`lastY` hold the position along the drag's axis.
  let drag = $state<{ startY: number; lastY: number; lastT: number; velocity: number } | null>(
    null
  );
  let dragAxis = $state<"x" | "y">("y");
  let offset = $state(0);
  const canDrag = $derived(!desktop);
  const swipesAside = $derived(desktop && presentation === "sheet");
  const along = (event: PointerEvent): number => (dragAxis === "x" ? event.clientX : event.clientY);

  const onpointerdown = (event: PointerEvent): void => {
    const axis = canDrag ? "y" : swipesAside && event.pointerType === "touch" ? "x" : null;
    if (axis === null || event.button !== 0 || (event.target as Element).closest("button, a")) {
      return;
    }
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    dragAxis = axis;
    const at = along(event);
    drag = { startY: at, lastY: at, lastT: event.timeStamp, velocity: 0 };
  };
  const onpointermove = (event: PointerEvent): void => {
    if (drag === null) return;
    const at = along(event);
    const dt = Math.max(1, event.timeStamp - drag.lastT);
    drag.velocity = (at - drag.lastY) / dt;
    drag.lastY = at;
    drag.lastT = event.timeStamp;
    offset = dragOffsetFor(at - drag.startY);
  };
  const onpointerup = (): void => {
    if (drag === null) return;
    // A finger held still before letting go is not a flick.
    const velocity = performance.now() - drag.lastT > 100 ? 0 : drag.velocity;
    const dismiss = shouldDismiss(offset, velocity);
    drag = null;
    if (dismiss) onclose();
    else offset = 0;
  };

  // ---- pull a sheet down from its body, once the body is scrolled to the top ----
  let body = $state<HTMLElement>();

  // The touch stays with the content while it (or something scrollable under the finger) is
  // scrolled down, and with controls that take drags.
  const holdsTouch = (target: EventTarget | null): boolean => {
    for (
      let el = target instanceof Element ? target : null;
      el && el !== body;
      el = el.parentElement
    ) {
      if (el.matches("input, textarea, select, canvas, [data-no-pull]")) return true;
      if (el.scrollTop > 0) return true;
    }
    return (body?.scrollTop ?? 0) > 0;
  };

  $effect(() => {
    const el = body;
    if (!el || !canDrag || presentation !== "sheet") return;
    // "idle" until the first move decides. "scroll": the content scrolls, until it reaches the
    // top while the finger still moves down, which hands the same touch over to the sheet
    // ("pull"). "off": a sideways touch, a second finger, or a control that takes drags.
    let gesture: "idle" | "scroll" | "pull" | "off" = "off";
    let x0 = 0;
    let lastY = 0;
    const begin = (y: number, time: number): void => {
      gesture = "pull";
      dragAxis = "y";
      drag = { startY: y, lastY: y, lastT: time, velocity: 0 };
    };
    const start = (event: TouchEvent): void => {
      gesture = event.touches.length === 1 ? "idle" : "off";
      x0 = event.touches[0].clientX;
      lastY = event.touches[0].clientY;
    };
    const move = (event: TouchEvent): void => {
      const touch = event.touches[0];
      const dy = touch.clientY - lastY;
      if (gesture === "idle") {
        const dx = touch.clientX - x0;
        if (Math.abs(dx) + Math.abs(dy) < 2) return;
        if (Math.abs(dx) > Math.abs(dy)) gesture = "off";
        else if (event.cancelable && pullsSheet(!holdsTouch(event.target), dx, dy)) {
          begin(lastY, event.timeStamp);
        } else gesture = "scroll";
      } else if (gesture === "scroll" && dy > 0 && !holdsTouch(event.target)) {
        begin(touch.clientY, event.timeStamp);
      }
      lastY = touch.clientY;
      if (gesture !== "pull" || drag === null) return;
      if (event.cancelable) event.preventDefault();
      const dt = Math.max(1, event.timeStamp - drag.lastT);
      drag.velocity = (touch.clientY - drag.lastY) / dt;
      drag.lastY = touch.clientY;
      drag.lastT = event.timeStamp;
      offset = dragOffsetFor(touch.clientY - drag.startY);
    };
    const end = (): void => {
      if (gesture === "pull") onpointerup();
      gesture = "off";
    };
    el.addEventListener("touchstart", start, { passive: true });
    el.addEventListener("touchmove", move, { passive: false });
    el.addEventListener("touchend", end);
    el.addEventListener("touchcancel", end);
    return () => {
      el.removeEventListener("touchstart", start);
      el.removeEventListener("touchmove", move);
      el.removeEventListener("touchend", end);
      el.removeEventListener("touchcancel", end);
    };
  });

  // ---- focus: into the layer on open, back to the opener on close ----
  onMount(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    panel?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected && !opener.closest("[inert]")) opener.focus({ preventScroll: true });
    };
  });

  const motion = $derived({ presentation, desktop, reduced, scale, dragOffset: () => offset });
  const coveredClass = $derived(
    top
      ? ""
      : desktop
        ? presentation === "sheet"
          ? "-translate-x-6"
          : "scale-[0.985]"
        : "-translate-y-2 scale-[0.94]"
  );
</script>

<div
  bind:this={panel}
  role="dialog"
  aria-modal={presentation === "sheet" || !desktop ? "true" : undefined}
  aria-labelledby={titleId}
  tabindex="-1"
  inert={!top}
  data-layer-depth={depth}
  class={[
    "fixed flex flex-col outline-none",
    presentation === "sheet" &&
      !desktop &&
      "inset-x-0 bottom-0 bg-surf pb-[env(safe-area-inset-bottom)]",
    presentation === "sheet" &&
      desktop &&
      "inset-y-0 right-0 w-[min(440px,100vw)] border-l border-line bg-surf",
    presentation === "full" && !desktop && "inset-0 bg-bg",
    presentation === "full" &&
      desktop &&
      "top-(--shell-top) right-0 bottom-0 left-(--shell-left) bg-bg",
    !drag && "transition-[transform,opacity] duration-(--dur-layer) ease-(--m-ease-out)",
    coveredClass
  ]}
  style:z-index={41 + 2 * depth}
  style:top={presentation === "sheet" && !desktop
    ? `calc(env(safe-area-inset-top) + ${40 + 32 * depth}px)`
    : undefined}
  style:transform={offset !== 0
    ? `${dragAxis === "x" ? "translateX" : "translateY"}(${offset}px)`
    : undefined}
  in:layerIn|global={motion}
  out:layerOut|global={motion}
>
  {#if presentation === "sheet"}
    <span class="draw-line absolute inset-x-0 top-0 z-1 h-0.75 origin-left bg-hi" aria-hidden="true"
    ></span>
  {/if}
  <!-- Dragging the header down is a touch shortcut for the close button beside it. -->
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <header
    class={[
      "flex shrink-0 items-center gap-1 select-none",
      (canDrag || swipesAside) && "touch-none",
      presentation === "full" && !desktop
        ? "h-13 bg-brand pr-1 pl-4 text-brand-fg"
        : "min-h-14 border-b border-line pr-2 pl-4",
      canDrag && "cursor-grab active:cursor-grabbing"
    ]}
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    onpointercancel={onpointerup}
  >
    {#if canDrag && presentation === "sheet"}
      <span class="absolute top-1.5 left-1/2 h-1 w-9 -translate-x-1/2 bg-line2" aria-hidden="true"
      ></span>
    {/if}
    <div class="flex min-w-0 flex-1 flex-col justify-center py-1">
      {#if crumbs.length > 0 && !(presentation === "full" && !desktop)}
        <nav aria-label={text().t("layer.breadcrumb")}>
          <ol class="flex min-w-0 items-center gap-1 font-mono text-xs text-muted">
            {#each crumbs as crumb (crumb.depth)}
              <li class="flex min-w-0 items-center gap-1">
                <button
                  type="button"
                  class="min-h-6 truncate hover:text-hi"
                  onclick={() => oncrumb(crumb.depth)}>{crumb.label}</button
                >
                <span aria-hidden="true">›</span>
              </li>
            {/each}
          </ol>
        </nav>
      {/if}
      <h2 id={titleId} class="truncate text-base font-black">{title}</h2>
    </div>
    <button
      type="button"
      class="press group/close flex size-11 shrink-0 items-center justify-center hover:bg-(--lane)"
      aria-label={text().t("layer.close")}
      title={desktop ? `${text().t("layer.close")} (Esc)` : undefined}
      onclick={onclose}
    >
      <span
        class="flex transition-transform duration-(--dur-layer) ease-(--m-ease-spring) group-hover/close:rotate-90"
        ><Icon icon={closeIcon} /></span
      >
    </button>
  </header>
  <div class="relative flex min-h-0 flex-1 flex-col">
    <div
      bind:this={body}
      class="no-scrollbar min-h-0 flex-1 overflow-y-auto overscroll-none pb-(--compare-space)"
      aria-busy={loading}
    >
      {@render children()}
    </div>
    <LayerLoading {loading} label={title} />
  </div>
</div>
