<script lang="ts">
  // The gallery's image viewer: a layer over the whole window on a dark scrim. The image fits the
  // screen; the wheel, two fingers or a double tap zoom, a drag pans; ← → and a sideways swipe
  // step through the gallery. Back, Esc and the close button close it (the layer system).
  import chevronLeft from "@iconify-icons/mdi/chevron-left";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import closeIcon from "@iconify-icons/mdi/close";
  import downloadIcon from "@iconify-icons/mdi/download";
  import zoomInIcon from "@iconify-icons/mdi/magnify-plus-outline";
  import zoomOutIcon from "@iconify-icons/mdi/magnify-minus-outline";
  import openIcon from "@iconify-icons/mdi/open-in-new";
  import { onMount, untrack } from "svelte";
  import { fade } from "svelte/transition";
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import type { GalleryState } from "#lib/layers/gallery-state.js";
  import {
    FIT,
    clampPan,
    closeUpZoom,
    downloadName,
    fitScale,
    maxZoom,
    swipeStep,
    zoomAt,
    type Pan,
    type Size
  } from "./gallery-view.js";

  let {
    gallery,
    depth,
    top,
    reduced,
    scale,
    onclose
  }: {
    gallery: GalleryState;
    depth: number;
    /** This is the top layer. */
    top: boolean;
    reduced: boolean;
    /** How much longer animations take (settings › Animation speed). */
    scale: number;
    onclose: () => void;
  } = $props();

  const text = useText();

  let index = $state(untrack(() => gallery.index));
  const count = $derived(gallery.items.length);
  const item = $derived(gallery.items[Math.min(index, count - 1)]);

  // The image's source (the next one after a failed load) and its own size once loaded.
  let attempt = $state(0);
  let natural = $state.raw<Size | null>(null);
  let pan = $state.raw<Pan>(FIT);
  // Transforms move with the finger; only a double tap, a button or a released swipe animate.
  let animate = $state(false);
  let swipeX = $state(0);
  $effect(() => {
    void item;
    attempt = 0;
    natural = null;
    pan = FIT;
    swipeX = 0;
  });
  const src = $derived(item.sources[attempt] ?? null);

  let stageWidth = $state(0);
  let stageHeight = $state(0);
  const stage = $derived<Size>({ w: stageWidth, h: stageHeight });
  const fit = $derived(natural ? fitScale(natural, stage) : 1);
  const size = $derived<Size | null>(natural ? { w: natural.w * fit, h: natural.h * fit } : null);
  const max = $derived(maxZoom(fit));
  const zoomed = $derived(pan.zoom > 1.01);
  // The stage resized (a rotation, a resized window): keep the image in bounds.
  $effect(() => {
    if (size)
      pan = clampPan(
        untrack(() => pan),
        size,
        stage,
        max
      );
  });

  const go = (step: number): void => {
    if (count < 2) return;
    animate = false;
    index = (index + step + count) % count;
  };

  const zoomTo = (zoom: number, x = 0, y = 0): void => {
    if (!size) return;
    pan = zoom <= 1 ? FIT : clampPan(zoomAt(pan, zoom, x, y), size, stage, max);
  };
  const toggleZoom = (x = 0, y = 0): void => {
    animate = true;
    zoomTo(zoomed ? 1 : closeUpZoom(fit, max), x, y);
  };

  // ---- pointer gestures on the stage ----
  let stageEl = $state<HTMLElement>();
  // The pointers down on the stage: bookkeeping for the gestures, never rendered.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const pointers = new Map<number, { x: number; y: number }>();
  let start = { x: 0, y: 0 };
  let moved = false;
  let pinched = false;
  let lastTap = { time: -Infinity, x: 0, y: 0 };

  /** A pointer's position from the stage's centre. */
  const at = (event: { clientX: number; clientY: number }): { x: number; y: number } => {
    const rect = stageEl?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: event.clientX - rect.left - rect.width / 2,
      y: event.clientY - rect.top - rect.height / 2
    };
  };

  const onpointerdown = (event: PointerEvent): void => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if ((event.target as Element).closest("button, a")) return;
    stageEl?.setPointerCapture(event.pointerId);
    const point = at(event);
    pointers.set(event.pointerId, point);
    animate = false;
    if (pointers.size === 1) {
      start = point;
      moved = false;
      pinched = false;
    } else {
      pinched = true;
      moved = true;
      swipeX = 0;
    }
  };

  const onpointermove = (event: PointerEvent): void => {
    const previous = pointers.get(event.pointerId);
    if (!previous) return;
    const point = at(event);
    if (pointers.size >= 2) {
      const [a, b] = [...pointers.values()];
      pointers.set(event.pointerId, point);
      const [c, d] = [...pointers.values()];
      if (!size) return;
      const before = Math.hypot(a.x - b.x, a.y - b.y) || 1;
      const after = Math.hypot(c.x - d.x, c.y - d.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      const next = zoomAt(
        pan,
        Math.min(max, Math.max(1, (pan.zoom * after) / before)),
        mid.x,
        mid.y
      );
      pan = clampPan(
        {
          zoom: next.zoom,
          x: next.x + (c.x + d.x) / 2 - mid.x,
          y: next.y + (c.y + d.y) / 2 - mid.y
        },
        size,
        stage,
        max
      );
      return;
    }
    pointers.set(event.pointerId, point);
    if (!moved && Math.hypot(point.x - start.x, point.y - start.y) > 8) moved = true;
    if (zoomed && size) {
      pan = clampPan(
        { zoom: pan.zoom, x: pan.x + point.x - previous.x, y: pan.y + point.y - previous.y },
        size,
        stage,
        max
      );
    } else if (!pinched && count > 1) {
      swipeX = point.x - start.x;
    }
  };

  const onpointerup = (event: PointerEvent): void => {
    if (!pointers.has(event.pointerId)) return;
    const point = at(event);
    pointers.delete(event.pointerId);
    if (pointers.size > 0) return;
    animate = true;
    swipeX = 0;
    if (!moved) {
      // A second tap close to the first, soon after it: zoom in there, or back out.
      if (
        event.timeStamp - lastTap.time < 300 &&
        Math.hypot(point.x - lastTap.x, point.y - lastTap.y) < 30
      ) {
        lastTap = { time: -Infinity, x: 0, y: 0 };
        toggleZoom(point.x, point.y);
      } else lastTap = { time: event.timeStamp, ...point };
      return;
    }
    if (!pinched && !zoomed) {
      const step = swipeStep(point.x - start.x, point.y - start.y);
      if (step !== 0) go(step);
    }
  };

  const onpointercancel = (): void => {
    pointers.clear();
    animate = true;
    swipeX = 0;
  };

  // The wheel zooms at the cursor (a trackpad pinch arrives as a wheel with Ctrl held). It must
  // cancel the page's scroll, so it cannot be a passive listener.
  $effect(() => {
    const el = stageEl;
    if (!el) return;
    const onwheel = (event: WheelEvent): void => {
      if (!size) return;
      event.preventDefault();
      animate = false;
      const unit = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? el.clientHeight : 1;
      const factor = Math.exp(-event.deltaY * unit * (event.ctrlKey ? 0.01 : 0.002));
      const point = at(event);
      zoomTo(Math.min(max, Math.max(1, pan.zoom * factor)), point.x, point.y);
    };
    el.addEventListener("wheel", onwheel, { passive: false });
    return () => el.removeEventListener("wheel", onwheel);
  });

  const onkeydown = (event: KeyboardEvent): void => {
    if (!top || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      event.preventDefault();
      go(event.key === "ArrowLeft" ? -1 : 1);
    }
  };

  // ---- download: a cross-origin file cannot be saved by `<a download>`, so it is fetched ----
  let saving = $state(false);
  const save = async (): Promise<void> => {
    const url = src;
    if (!url || saving) return;
    saving = true;
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const blobUrl = URL.createObjectURL(await response.blob());
      const link = document.createElement("a");
      link.href = blobUrl;
      link.download = downloadName(url);
      link.click();
      setTimeout(() => URL.revokeObjectURL(blobUrl), 30_000);
    } catch {
      // No CORS or no connection: the original, where the browser can save it.
      window.open(url, "_blank", "noopener");
    } finally {
      saving = false;
    }
  };

  // ---- focus: into the viewer on open, back to the opener on close ----
  let root = $state<HTMLElement>();
  onMount(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    root?.focus({ preventScroll: true });
    return () => {
      if (opener?.isConnected && !opener.closest("[inert]")) opener.focus({ preventScroll: true });
    };
  });

  const button =
    "press flex size-11 shrink-0 items-center justify-center hover:bg-white/10 disabled:opacity-40";
</script>

<svelte:window {onkeydown} />

<div
  bind:this={root}
  role="dialog"
  aria-modal="true"
  aria-label={`${gallery.title} · ${text().t("gallery.title")}`}
  tabindex="-1"
  inert={!top}
  data-layer-depth={depth}
  class="fixed inset-0 flex flex-col bg-black/90 text-white outline-none"
  style:z-index={41 + 2 * depth}
  transition:fade|global={{ duration: reduced ? 0 : 200 * scale }}
>
  <header class="flex shrink-0 items-center gap-1 pt-[env(safe-area-inset-top)] pr-1 pl-4">
    <div class="flex min-h-14 min-w-0 flex-1 flex-col justify-center py-1">
      <p class="truncate text-xs text-white/70">{gallery.title}</p>
      <h2 class="truncate text-base font-black">{item.label}</h2>
    </div>
    {#if count > 1}
      <span class="shrink-0 px-1 font-mono text-xs text-white/70">{index + 1} / {count}</span>
    {/if}
    <button
      type="button"
      class={button}
      aria-label={text().t(zoomed ? "gallery.fit" : "gallery.actualSize")}
      title={text().t(zoomed ? "gallery.fit" : "gallery.actualSize")}
      disabled={!size}
      onclick={() => toggleZoom()}
    >
      <Icon icon={zoomed ? zoomOutIcon : zoomInIcon} />
    </button>
    {#if src}
      <a
        href={src}
        target="_blank"
        rel="noopener noreferrer"
        class={button}
        aria-label={text().t("gallery.open")}
        title={text().t("gallery.open")}
      >
        <Icon icon={openIcon} />
      </a>
      <button
        type="button"
        class={[button, "relative overflow-hidden"]}
        aria-label={text().t("gallery.download")}
        title={text().t("gallery.download")}
        aria-busy={saving}
        onclick={() => void save()}
      >
        <Icon icon={downloadIcon} />
        {#if saving}<span class="nav-progress absolute inset-x-0 bottom-0 h-0.75" aria-hidden="true"
          ></span>{/if}
      </button>
    {/if}
    <button
      type="button"
      class={button}
      aria-label={text().t("layer.close")}
      title={`${text().t("layer.close")} (Esc)`}
      onclick={onclose}
    >
      <Icon icon={closeIcon} />
    </button>
  </header>

  <div
    bind:this={stageEl}
    bind:clientWidth={stageWidth}
    bind:clientHeight={stageHeight}
    class={[
      "relative min-h-0 flex-1 touch-none overflow-hidden select-none",
      zoomed && "cursor-grab active:cursor-grabbing"
    ]}
    role="presentation"
    {onpointerdown}
    {onpointermove}
    {onpointerup}
    {onpointercancel}
  >
    {#if src === null}
      <p class="absolute inset-0 flex items-center justify-center p-6 text-sm text-white/70">
        {text().t("gallery.unavailable")}
      </p>
    {:else}
      {#if natural === null}
        <span class="nav-progress absolute inset-x-0 top-0 h-0.75" aria-hidden="true"></span>
      {/if}
      <div
        class={[
          "absolute top-1/2 left-1/2",
          !size && "invisible",
          animate && "transition-transform duration-(--dur-quick) ease-(--m-ease-out)"
        ]}
        style:width={size ? `${size.w}px` : undefined}
        style:height={size ? `${size.h}px` : undefined}
        style:transform={`translate(-50%, -50%) translate(${pan.x + swipeX}px, ${pan.y}px) scale(${pan.zoom})`}
      >
        <img
          {src}
          alt={`${gallery.title} · ${item.label}`}
          draggable="false"
          decoding="async"
          class="block size-full"
          onload={(event) => {
            const img = event.currentTarget as HTMLImageElement;
            natural = { w: img.naturalWidth, h: img.naturalHeight };
          }}
          onerror={() => (attempt += 1)}
        />
      </div>
    {/if}

    {#if count > 1}
      <button
        type="button"
        class={[button, "absolute top-1/2 left-1 -translate-y-1/2 bg-black/40"]}
        aria-label={text().t("gallery.previous")}
        title={`${text().t("gallery.previous")} (←)`}
        onclick={() => go(-1)}
      >
        <Icon icon={chevronLeft} size={28} />
      </button>
      <button
        type="button"
        class={[button, "absolute top-1/2 right-1 -translate-y-1/2 bg-black/40"]}
        aria-label={text().t("gallery.next")}
        title={`${text().t("gallery.next")} (→)`}
        onclick={() => go(1)}
      >
        <Icon icon={chevronRight} size={28} />
      </button>
    {/if}
  </div>
</div>
