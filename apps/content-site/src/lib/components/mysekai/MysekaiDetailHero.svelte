<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    title = null,
    media,
    tags,
    children
  }: {
    /** The page `h1`; without it the hero is the loading placeholder. */
    title?: string | null;
    /** The image, drawn inside the sunken square frame. */
    media?: Snippet;
    /** Chips above the title. */
    tags?: Snippet;
    /** Everything under the title: description, chips, facts, footnotes. */
    children?: Snippet;
  } = $props();

  const titleId = $props.id();
</script>

<section
  class="card content-card-shell shadow-sm"
  aria-labelledby={title ? titleId : undefined}
  data-testid="detail-hero"
>
  <div
    class="grid gap-4 p-4 sm:grid-cols-[10rem_minmax(0,1fr)] sm:items-center sm:p-5 lg:grid-cols-[11rem_minmax(0,1fr)] lg:gap-6"
  >
    <!-- The game's hero images are 128–152px, so the frame stays a small square (10rem, 11rem
         from lg) that hugs the artwork drawn at its natural size, on phones too. -->
    <div
      class={`relative size-40 overflow-hidden rounded-2xl bg-(--archive-surface-sunken) lg:size-44 ${media ? "" : "animate-pulse motion-reduce:animate-none"}`}
      data-testid="detail-hero-frame"
    >
      {@render media?.()}
    </div>
    <div class="flex min-w-0 flex-col gap-3">
      {#if tags}
        <div class="flex flex-wrap gap-1.5">{@render tags()}</div>
      {:else if !title}
        <div class="h-5 w-32 rounded-full bg-(--archive-surface-sunken)"></div>
      {/if}
      {#if title}
        <h1
          id={titleId}
          class="text-2xl/tight font-extrabold tracking-tight wrap-break-word text-(--archive-text-strong) md:text-3xl/tight"
        >
          {title}
        </h1>
      {:else}
        <div class="h-8 w-2/3 rounded bg-(--archive-surface-sunken)"></div>
      {/if}
      {@render children?.()}
    </div>
  </div>
</section>
