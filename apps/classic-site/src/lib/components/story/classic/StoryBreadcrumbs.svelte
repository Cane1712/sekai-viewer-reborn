<script lang="ts">
  import type { ClassicCrumb } from "#classic/story/classic-story.js";

  interface Props {
    crumbs: ClassicCrumb[];
    label: string;
  }

  let { crumbs, label }: Props = $props();
</script>

<nav class="cv-breadcrumbs" aria-label={label}>
  <ol>
    {#each crumbs as crumb, index (index)}
      {#if index === crumbs.length - 1 || !crumb.href}
        <li aria-current={index === crumbs.length - 1 ? "page" : undefined}>{crumb.label}</li>
      {:else}
        <li><a href={crumb.href}>{crumb.label}</a></li>
      {/if}
    {/each}
  </ol>
</nav>
