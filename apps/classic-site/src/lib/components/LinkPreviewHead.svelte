<!-- Render inside the root layout's `<svelte:head>`: a per-item preview when the page has one,
     else the site-wide default. -->
<script lang="ts">
  import type { DiscordEmbedSeo } from "#content/lib/seo/discord-embed.js";
  import {
    buildDefaultLinkPreview,
    LINK_PREVIEW_DESCRIPTION,
    LINK_PREVIEW_SITE_NAME,
    type LinkPreviewUrl
  } from "#classic/seo/link-preview.js";
  import DiscordEmbedHead from "#content/lib/components/shared/DiscordEmbedHead.svelte";
  import { asset } from "$app/paths";

  let { url, seo = null }: { url: LinkPreviewUrl; seo?: DiscordEmbedSeo | null } = $props();

  const preview = $derived(
    seo ? null : buildDefaultLinkPreview(url, asset("images/thumbnail.jpg"))
  );
</script>

{#if seo}
  <DiscordEmbedHead {seo} />
{:else}
  <meta name="description" content={LINK_PREVIEW_DESCRIPTION} />
  <meta property="og:site_name" content={LINK_PREVIEW_SITE_NAME} />
  <meta property="og:type" content="website" />
  {#if preview}<meta property="og:url" content={preview.pageUrl} />{/if}
  <meta property="og:title" content={LINK_PREVIEW_SITE_NAME} />
  <meta property="og:description" content={LINK_PREVIEW_DESCRIPTION} />
  {#if preview}<meta property="og:image" content={preview.imageUrl} />{/if}
  <meta name="twitter:card" content="summary_large_image" />
  {#if preview}<meta name="twitter:url" content={preview.pageUrl} />{/if}
  <meta name="twitter:title" content={LINK_PREVIEW_SITE_NAME} />
  <meta name="twitter:description" content={LINK_PREVIEW_DESCRIPTION} />
  {#if preview}<meta name="twitter:image" content={preview.imageUrl} />{/if}
{/if}
