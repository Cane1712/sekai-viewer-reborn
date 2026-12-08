<script lang="ts">
  import type { HTMLImgAttributes } from "svelte/elements";

  /**
   * An `<img>` that shows the shared loading placeholder (the daisyUI `skeleton`) until
   * it has loaded, then fades in once. `placeholder="self"` draws the placeholder on the
   * image box; `"parent"` adds an overlay that fills the image's parent frame, which must
   * be positioned (`relative`), and leaves the frame's own background and radius alone.
   * A failed image drops the placeholder and keeps the caller's `onerror`.
   *
   * Server-rendered images start without the placeholder: after hydration an image that
   * has already loaded (or failed) never shows it, one still on its way does. A lazy
   * image's placeholder holds still until it nears the viewport, so long lists do not run
   * an animation per off-screen item.
   */
  let {
    alt,
    src,
    loading,
    placeholder = "self",
    class: className,
    onload,
    onerror,
    ...rest
  }: HTMLImgAttributes & {
    alt: string;
    /** Where the placeholder is drawn while the image is pending. */
    placeholder?: "self" | "parent";
  } = $props();

  type LoadStatus = "idle" | "pending" | "loaded" | "complete" | "failed";

  // "loaded" fades in after a wait, then settles to "complete" so the fade never replays.
  let status = $state<LoadStatus>("idle");
  let image: HTMLImageElement | null = $state(null);
  let nearViewport = $state(false);

  $effect(() => {
    void src;
    if (!image) return;
    if (!image.complete) {
      status = "pending";
    } else {
      status = image.naturalWidth > 0 ? "complete" : "failed";
    }
  });

  $effect(() => {
    if (loading !== "lazy" || status !== "pending" || nearViewport || !image) return;
    if (typeof IntersectionObserver === "undefined") {
      nearViewport = true;
      return;
    }
    // About the distance at which browsers start fetching lazy images.
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          nearViewport = true;
          observer.disconnect();
        }
      },
      { rootMargin: "1250px" }
    );
    observer.observe(image);
    return () => observer.disconnect();
  });

  const pending = $derived(status === "pending");
  const still = $derived(loading === "lazy" && !nearViewport);
</script>

{#if placeholder === "parent" && pending}
  <span
    class={[
      "skeleton pointer-events-none absolute inset-0 rounded-[inherit]",
      still && "animate-none"
    ]}
    aria-hidden="true"
  ></span>
{/if}
<img
  bind:this={image}
  {...rest}
  {src}
  {alt}
  {loading}
  class={[className, placeholder === "self" && pending && ["skeleton", still && "animate-none"]]}
  class:placeholder-image-fade-in={status === "loaded"}
  onload={(event) => {
    status = status === "pending" ? "loaded" : "complete";
    onload?.(event);
  }}
  onerror={(event) => {
    status = "failed";
    onerror?.(event);
  }}
  onanimationend={(event) => {
    if (event.animationName.endsWith("placeholder-image-fade-in")) status = "complete";
  }}
/>

<style>
  .placeholder-image-fade-in {
    animation: placeholder-image-fade-in 180ms ease-out;
  }

  @keyframes placeholder-image-fade-in {
    from {
      opacity: 0;
    }
  }

  :global(:root[data-low-motion]) .placeholder-image-fade-in {
    animation: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .placeholder-image-fade-in {
      animation: none;
    }
  }
</style>
