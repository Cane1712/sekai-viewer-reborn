<!-- A list card: a link card with `href` (add `external` for a new tab) or a button card with
     `onclick`. -->
<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    src: string | null;
    alt: string;
    href?: string;
    external?: boolean;
    onclick?: (event: MouseEvent) => void;
    /** The media's height as a share of its width. */
    ratio?: string;
    fit?: "contain" | "cover";
    mediaOffset?: boolean;
    /** Set on button cards so returning to the list scrolls back to them. */
    anchorKey?: string;
    /** Extra content over the media (spoiler covers, badges). */
    overlay?: Snippet;
    children?: Snippet;
    ariaLabel?: string;
    ariaHaspopup?: "dialog";
  };

  let {
    src,
    alt,
    href,
    external = false,
    onclick,
    ratio = "75%",
    fit = "contain",
    mediaOffset = false,
    anchorKey,
    overlay,
    children,
    ariaLabel,
    ariaHaspopup
  }: Props = $props();
</script>

{#snippet body()}
  <span
    class="cv-card-media relative block overflow-hidden"
    style:padding-top={ratio}
    style:margin-top={mediaOffset ? "0.5em" : undefined}
  >
    {#if src}
      <img
        {src}
        {alt}
        class={[
          "absolute inset-0 size-full",
          fit === "contain" ? "object-contain" : "object-cover"
        ]}
        loading="lazy"
        decoding="async"
      />
    {/if}
  </span>
  {#if children}
    <span class="cv-card-content block" style:padding-bottom="16px">{@render children()}</span>
  {/if}
  {#if overlay}{@render overlay()}{/if}
{/snippet}

{#if href}
  <a
    {href}
    class="cv-link-plain block"
    target={external ? "_blank" : undefined}
    rel={external ? "noopener noreferrer" : undefined}
    aria-label={ariaLabel}
    {onclick}
  >
    <div class="cv-card relative cursor-pointer">{@render body()}</div>
  </a>
{:else}
  <button
    type="button"
    class="cv-card relative block w-full cursor-pointer p-0 text-left"
    data-list-anchor={anchorKey}
    aria-label={ariaLabel}
    aria-haspopup={ariaHaspopup}
    {onclick}
  >
    {@render body()}
  </button>
{/if}
