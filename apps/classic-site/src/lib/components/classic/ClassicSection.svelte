<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    /** The header text; leave it out for a block without a header. */
    title?: string;
    /** Content next to the title, on its right (a chip, a button). */
    titleExtra?: Snippet;
    /** `md` for detail pages; default is lg. */
    maxWidth?: "md" | "lg";
    /** Heading level of the header; the page's own title is the h1. */
    headingLevel?: 1 | 2 | 3;
    id?: string;
    class?: string;
    children: Snippet;
  };

  let {
    title,
    titleExtra,
    maxWidth = "lg",
    headingLevel = 2,
    id,
    class: className = "",
    children
  }: Props = $props();
</script>

{#if title}
  <div class="flex flex-wrap items-center gap-2">
    <svelte:element this={`h${headingLevel}`} class="cv-page-header" {id}>{title}</svelte:element>
    {#if titleExtra}{@render titleExtra()}{/if}
  </div>
{/if}
<div
  class={["cv-container-content", maxWidth === "md" && "max-w-[900px]", className]}
  aria-labelledby={title && id ? id : undefined}
  role={title && id ? "region" : undefined}
>
  {@render children()}
</div>
