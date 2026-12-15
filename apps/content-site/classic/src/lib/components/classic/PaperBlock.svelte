<script lang="ts">
  import type { Snippet } from "svelte";

  type Props = {
    title?: string;
    headingLevel?: 2 | 3 | 4;
    class?: string;
    children: Snippet;
  };

  let { title, headingLevel = 3, class: className = "", children }: Props = $props();
</script>

<section class={["cv-paper-container", className]}>
  {#if title}
    <svelte:element this={`h${headingLevel}`} class="cv-h6 cv-gutter-bottom">{title}</svelte:element
    >
  {/if}
  {@render children()}
</section>
