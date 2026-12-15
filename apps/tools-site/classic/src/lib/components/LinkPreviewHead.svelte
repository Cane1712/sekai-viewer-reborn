<!-- Render inside the root layout's `<svelte:head>`: the one set of preview tags on every page. -->
<script lang="ts">
  import { asset } from "$app/paths";
  import {
    buildDefaultLinkPreview,
    LINK_PREVIEW_DESCRIPTION,
    LINK_PREVIEW_SITE_NAME,
    type LinkPreviewUrl
  } from "#classic/seo/link-preview.js";

  let { url }: { url: LinkPreviewUrl } = $props();

  const preview = $derived(buildDefaultLinkPreview(url, asset("images/thumbnail.jpg")));
</script>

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
