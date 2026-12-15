<!-- No breadcrumbs and no region switcher: region is a setting. Further blocks of a detail page
     use ClassicSection. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { createPageTitle } from "#classic/page-title.js";
  import ClassicSection from "./ClassicSection.svelte";

  type Props = {
    title: string;
    /** The document title's page part (before " | Sekai Viewer"); defaults to `title`. */
    documentTitle?: string;
    /** Document title parts after the page part, such as the region label. */
    documentTitleContext?: Array<string | null | undefined>;
    titleExtra?: Snippet;
    maxWidth?: "md" | "lg";
    class?: string;
    /** Rendered in <svelte:head> after the title (meta tags, Discord embeds). */
    head?: Snippet;
    children: Snippet;
  };

  let {
    title,
    documentTitle,
    documentTitleContext = [],
    titleExtra,
    maxWidth = "lg",
    class: className = "",
    head,
    children
  }: Props = $props();
</script>

<svelte:head>
  <title>{createPageTitle(documentTitle ?? title, ...documentTitleContext)}</title>
  {#if head}{@render head()}{/if}
</svelte:head>

<ClassicSection {title} {titleExtra} {maxWidth} headingLevel={1} class={className}>
  {@render children()}
</ClassicSection>
