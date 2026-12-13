<script lang="ts">
  import AssetImage from "./asset-image.svelte";
  import type { BannerListCardProps, BannerListCardStatusTone } from "./banner-list-card.types";
  import { LIST_CARD_ID_CLASS } from "./list-card-id";

  /**
   * Catalogue list card: the banner sits on top, whole and uncovered, at its own aspect
   * ratio; the optional ID line, the title, and a muted meta line sit below it on the card
   * surface.
   */
  let {
    href,
    onclick,
    bannerSrc,
    bannerFallbackSrc,
    bannerClass = "aspect-488/208",
    title,
    idText,
    meta = [],
    status = null,
    trailing,
    concealed = false,
    overlay
  }: BannerListCardProps = $props();

  const STATUS_TONE_CLASS: Record<BannerListCardStatusTone, string> = {
    current: "badge-success",
    upcoming: "badge-info"
  };

  const metaLine = $derived(meta.filter(Boolean).join(" · "));

  // The hover lift is for fine pointers only and stays off with reduced motion or the
  // site's low-motion setting. The primary border marks fine-pointer hover and keyboard focus.
  const cardClass =
    "card relative isolate h-full w-full overflow-hidden rounded-2xl border border-(--archive-border-subtle) bg-(--archive-surface-default) text-start shadow-sm transition-[translate,box-shadow,border-color] duration-180 ease-out pointer-fine:hover:border-primary focus-visible:border-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary motion-safe:pointer-fine:hover:-translate-y-1 pointer-fine:hover:shadow-md motion-reduce:transition-none in-data-low-motion:translate-none! in-data-low-motion:transition-none";
</script>

{#snippet content()}
  <span class={`relative block overflow-hidden bg-(--archive-surface-sunken) ${bannerClass}`}>
    {#if bannerSrc && !concealed}
      <!-- If the banner and its fallback both fail, the plain sunken surface stays. -->
      <AssetImage
        src={bannerSrc}
        fallbackSrc={bannerFallbackSrc}
        alt=""
        loadMode="visible"
        imageClass="size-full object-cover"
        buttonClass="block size-full"
        showFailure={false}
      />
    {/if}
  </span>
  <!-- While concealed the text block keeps its height but carries no item text. -->
  <span class="flex min-w-0 flex-col gap-1 p-3" aria-hidden={concealed || undefined}>
    <span class="flex min-h-7 min-w-0 items-center gap-2">
      {#if concealed}
        <span class="invisible text-base/snug">&nbsp;</span>
      {:else}
        <!-- A heading is not allowed inside a button, so only the link form uses one. -->
        <svelte:element
          this={href === undefined ? "span" : "h2"}
          class="min-w-0 flex-1 truncate text-base/snug font-semibold text-(--archive-text-strong)"
          data-i18n-keep>{title}</svelte:element
        >
        {#if trailing}
          <span class="flex shrink-0">{@render trailing()}</span>
        {/if}
      {/if}
    </span>
    {#if idText !== undefined}
      <!-- Shown above the title (order-first) but after it in the DOM, so the card's name starts
           with the title. One line tall even when empty. A title that falls back to the ID keeps
           the line's space but not a second copy of the ID. -->
      <span class={["order-first block h-lh", LIST_CARD_ID_CLASS, idText === title && "invisible"]}
        >{concealed ? "" : idText}</span
      >
    {/if}
    <span
      class="flex min-h-5 min-w-0 items-center gap-2 text-xs text-(--archive-text-muted) tabular-nums"
    >
      {#if !concealed}
        {#if status}
          <span
            class={`badge badge-soft badge-sm shrink-0 font-semibold ${STATUS_TONE_CLASS[status.tone]}`}
            >{status.label}</span
          >
        {/if}
        <span class="min-w-0 truncate">{metaLine}</span>
      {/if}
    </span>
  </span>
  {#if overlay}
    <!-- Only phrasing content is allowed inside a button, so the button form uses a span. -->
    <svelte:element this={href === undefined ? "span" : "div"} class="absolute inset-0 z-30 block"
      >{@render overlay()}</svelte:element
    >
  {/if}
{/snippet}

{#if href === undefined}
  <button type="button" class={cardClass} {onclick}>{@render content()}</button>
{:else}
  <a {href} class={cardClass} {onclick}>{@render content()}</a>
{/if}
