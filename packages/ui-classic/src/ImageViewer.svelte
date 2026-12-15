<!-- Full-screen image viewer: zoom (buttons, wheel, pinch, double click), pan by dragging,
     previous/next, Escape to close. -->
<script lang="ts" module>
  export type ClassicViewerImage = {
    src: string;
    alt: string;
    /** Shown in the bottom bar; defaults to `alt`. */
    caption?: string;
    /** Offered as a download link in the bottom bar when set. */
    downloadHref?: string;
    /** Offered as an "open in new window" link in the bottom bar when set. */
    openHref?: string;
    /** Accessible name of that link; defaults to `labels.openInNewWindow`. */
    openLabel?: string;
  };

  export type ClassicViewerLabels = {
    dialog: string;
    close: string;
    previous: string;
    next: string;
    zoomIn: string;
    zoomOut: string;
    reset: string;
    download: string;
    /** Default name of the `openHref` link. */
    openInNewWindow?: string;
  };
</script>

<script lang="ts">
  import Icon from "@iconify/svelte";
  import { classicIcon } from "./icons";
  import { focusTrap, lockScroll, portal } from "./dom";

  type Props = {
    open: boolean;
    images: readonly ClassicViewerImage[];
    index?: number;
    onclose?: () => void;
    labels?: Partial<ClassicViewerLabels>;
  };

  let {
    open = $bindable(false),
    images,
    index = $bindable(0),
    onclose,
    labels = {}
  }: Props = $props();

  const text = $derived<ClassicViewerLabels>({
    dialog: "Image viewer",
    close: "Close",
    previous: "Previous image",
    next: "Next image",
    zoomIn: "Zoom in",
    zoomOut: "Zoom out",
    reset: "Reset zoom",
    download: "Download",
    openInNewWindow: "Open in new window",
    ...labels
  });

  const MIN_SCALE = 0.5;
  const MAX_SCALE = 8;

  let scale = $state(1);
  let x = $state(0);
  let y = $state(0);
  let dragging = $state(false);
  // Active pointers for pinch zoom: read in handlers only, never rendered.
  // eslint-disable-next-line svelte/prefer-svelte-reactivity
  const pointers = new Map<number, { x: number; y: number }>();
  let pinchStart: { distance: number; scale: number } | null = null;

  let stage = $state<HTMLElement | null>(null);
  const image = $derived(images[index] ?? null);
  const hasMany = $derived(images.length > 1);

  const reset = (): void => {
    scale = 1;
    x = 0;
    y = 0;
  };

  $effect(() => {
    void index;
    reset();
  });

  const close = (): void => {
    open = false;
    onclose?.();
  };

  // With no image at `index` (an empty collection, or one that shrank while open) nothing is
  // shown, so the viewer closes rather than stay open with no way out.
  $effect(() => {
    if (open && image === null) close();
  });

  $effect(() => {
    if (!open || image === null) return;
    return lockScroll();
  });

  const zoomTo = (next: number): void => {
    scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, next));
    if (scale <= 1) {
      x = 0;
      y = 0;
    }
  };

  const step = (delta: number): void => {
    if (!hasMany) return;
    index = (index + delta + images.length) % images.length;
  };

  const onKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      close();
    } else if (event.key === "ArrowLeft") {
      step(-1);
    } else if (event.key === "ArrowRight") {
      step(1);
    } else if (event.key === "+" || event.key === "=") {
      zoomTo(scale * 1.25);
    } else if (event.key === "-") {
      zoomTo(scale / 1.25);
    } else if (event.key === "0") {
      reset();
    }
  };

  const onWheel = (event: WheelEvent): void => {
    event.preventDefault();
    zoomTo(scale * (event.deltaY < 0 ? 1.1 : 1 / 1.1));
  };

  // Not passive, so the wheel zooms instead of scrolling the page.
  $effect(() => {
    if (!stage) return;
    const node = stage;
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  });

  const distance = (): number => {
    const [a, b] = [...pointers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  };

  const onPointerDown = (event: PointerEvent): void => {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2) pinchStart = { distance: distance(), scale };
    dragging = pointers.size === 1;
  };

  const onPointerMove = (event: PointerEvent): void => {
    const last = pointers.get(event.pointerId);
    if (!last) return;
    pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (pointers.size === 2 && pinchStart && pinchStart.distance > 0) {
      zoomTo((pinchStart.scale * distance()) / pinchStart.distance);
      return;
    }
    if (dragging) {
      x += event.clientX - last.x;
      y += event.clientY - last.y;
    }
  };

  const onPointerUp = (event: PointerEvent): void => {
    pointers.delete(event.pointerId);
    if (pointers.size < 2) pinchStart = null;
    dragging = pointers.size === 1;
  };
</script>

{#if open && image}
  <div
    class="cv-image-viewer"
    role="dialog"
    aria-modal="true"
    aria-label={text.dialog}
    tabindex="-1"
    use:portal
    use:focusTrap
    onkeydown={onKeydown}
  >
    <button
      type="button"
      class="cv-icon-button cv-image-viewer__close"
      aria-label={text.close}
      onclick={close}
    >
      <Icon icon={classicIcon("mdi:close")} />
    </button>
    <div
      class="cv-image-viewer__stage"
      data-dragging={dragging ? "" : undefined}
      bind:this={stage}
      onpointerdown={onPointerDown}
      onpointermove={onPointerMove}
      onpointerup={onPointerUp}
      onpointercancel={onPointerUp}
      ondblclick={() => (scale > 1 ? reset() : zoomTo(2))}
      role="presentation"
    >
      <img
        class="cv-image-viewer__image"
        src={image.src}
        alt={image.alt}
        draggable="false"
        style:transform={`translate(-50%, -50%) translate(${x}px, ${y}px) scale(${scale})`}
      />
      {#if hasMany}
        <button
          type="button"
          class="cv-icon-button cv-image-viewer__nav cv-image-viewer__nav--prev"
          aria-label={text.previous}
          onclick={() => step(-1)}
          onpointerdown={(event) => event.stopPropagation()}
        >
          <Icon icon={classicIcon("mdi:chevron-left")} />
        </button>
        <button
          type="button"
          class="cv-icon-button cv-image-viewer__nav cv-image-viewer__nav--next"
          aria-label={text.next}
          onclick={() => step(1)}
          onpointerdown={(event) => event.stopPropagation()}
        >
          <Icon icon={classicIcon("mdi:chevron-right")} />
        </button>
      {/if}
    </div>
    <div class="cv-image-viewer__bar">
      <button
        type="button"
        class="cv-icon-button"
        aria-label={text.zoomOut}
        onclick={() => zoomTo(scale / 1.25)}
      >
        <Icon icon={classicIcon("mdi:magnify-minus-outline")} />
      </button>
      <button type="button" class="cv-icon-button" aria-label={text.reset} onclick={reset}>
        <Icon icon={classicIcon("mdi:fit-to-screen-outline")} />
      </button>
      <button
        type="button"
        class="cv-icon-button"
        aria-label={text.zoomIn}
        onclick={() => zoomTo(scale * 1.25)}
      >
        <Icon icon={classicIcon("mdi:magnify-plus-outline")} />
      </button>
      {#if image.openHref}
        <a
          class="cv-icon-button"
          href={image.openHref}
          target="_blank"
          rel="noopener"
          aria-label={image.openLabel ?? text.openInNewWindow}
          title={image.openLabel ?? text.openInNewWindow}
        >
          <Icon icon={classicIcon("mdi:open-in-new")} />
        </a>
      {/if}
      {#if image.downloadHref}
        <a class="cv-icon-button" href={image.downloadHref} download aria-label={text.download}>
          <Icon icon={classicIcon("mdi:download")} />
        </a>
      {/if}
      <span class="cv-image-viewer__caption">
        {image.caption ?? image.alt}{#if hasMany}&nbsp;({index + 1} / {images.length}){/if}
      </span>
    </div>
  </div>
{/if}
