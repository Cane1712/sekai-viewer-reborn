<script lang="ts">
  // One item of Now › Also running: its picture (a banner, a jacket), what it is and until when,
  // and its name. With `progress`, a line along the bottom shows how far it has run. Without a
  // picture, or when it is missing, the text takes the whole card.
  import LiveBar from "#lib/components/content/LiveBar.svelte";
  import LayerLink from "../LayerLink.svelte";

  let {
    href,
    name,
    meta,
    src,
    fallback = null,
    square = false,
    ending = false,
    progress = null,
    delay = 0
  }: {
    href: string;
    name: string;
    meta: string;
    src: string | null;
    /** Shown whole when `src` is missing (a gacha's logo). */
    fallback?: string | null;
    /** A jacket; otherwise a 2:1 banner. */
    square?: boolean;
    /** In its last day: when it ends is in the accent. */
    ending?: boolean;
    progress?: number | null;
    delay?: number;
  } = $props();

  const pictures = $derived([src, fallback].filter((url) => url !== null));
  let missing = $state(0);
  $effect(() => {
    void src;
    missing = 0;
  });
  const picture = $derived(pictures[missing]);
</script>

<LayerLink
  {href}
  class="group relative flex w-72 shrink-0 snap-start items-center gap-3 border border-line bg-surf p-3 hover:text-hi lg:w-auto"
>
  {#if picture}
    <span
      class={[
        "block shrink-0 overflow-hidden",
        picture === src && "bg-line",
        square ? "size-14" : "aspect-2/1 w-24"
      ]}
    >
      <img
        src={picture}
        alt=""
        loading="lazy"
        decoding="async"
        class={[
          "size-full transition-transform duration-(--dur-layer) ease-out group-hover:scale-106",
          picture === src ? "object-cover" : "object-contain"
        ]}
        onerror={() => (missing += 1)}
      />
    </span>
  {/if}
  <span class="flex min-w-0 flex-1 flex-col gap-1">
    <span class={["text-xs", ending ? "font-bold text-now" : "text-muted"]}>{meta}</span>
    <span class="line-clamp-2 text-sm font-bold">{name}</span>
  </span>
  {#if progress !== null}
    <LiveBar
      fraction={progress}
      {delay}
      class="absolute! inset-x-0 -bottom-px h-[3px] bg-line"
      fill="bg-hi"
      head="size-2 [--live-reach:2.2]"
    />
  {/if}
</LayerLink>
