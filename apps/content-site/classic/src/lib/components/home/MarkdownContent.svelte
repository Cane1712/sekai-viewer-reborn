<!-- Every node is a Svelte element, so the source cannot inject markup. -->
<script lang="ts">
  import type { MdBlock, MdInline } from "#classic/markdown.js";

  let { blocks, class: className = "" }: { blocks: MdBlock[]; class?: string } = $props();

  const headingClass: Record<number, string> = {
    1: "cv-h4",
    2: "cv-h5",
    3: "cv-h6",
    4: "cv-subtitle1 cv-bold",
    5: "cv-subtitle2 cv-bold",
    6: "cv-subtitle2"
  };
  const isExternal = (href: string): boolean => /^(https?:|mailto:)/.test(href);
</script>

{#snippet inlines(nodes: MdInline[])}
  {#each nodes as node, index (index)}
    {#if node.type === "text"}{node.text}{:else if node.type === "strong"}<strong
        >{@render inlines(node.children)}</strong
      >{:else if node.type === "em"}<em>{@render inlines(node.children)}</em
      >{:else if node.type === "code"}<code
        class="rounded-sm bg-(--cv-action-hover) px-1 font-mono text-[0.875em]">{node.text}</code
      >{:else if node.type === "link"}<a
        class="md-link"
        href={node.href}
        target={isExternal(node.href) ? "_blank" : undefined}
        rel={isExternal(node.href) ? "noopener noreferrer" : undefined}
        >{@render inlines(node.children)}</a
      >{:else if node.type === "image"}<img
        class="inline-block h-auto max-w-full"
        src={node.src}
        alt={node.alt}
        loading="lazy"
        referrerpolicy="no-referrer"
      />{:else if node.type === "break"}<br />{/if}
  {/each}
{/snippet}

{#snippet renderBlocks(items: MdBlock[])}
  {#each items as block, index (index)}
    {#if block.type === "heading"}
      <svelte:element
        this={`h${Math.min(block.level + 1, 6)}`}
        class={`${headingClass[block.level]} mt-4 mb-2`}
        >{@render inlines(block.children)}</svelte:element
      >
    {:else if block.type === "paragraph"}
      <p class="cv-body1 my-2">{@render inlines(block.children)}</p>
    {:else if block.type === "list"}
      {#if block.ordered}
        <ol class="my-2 list-decimal ps-8" start={block.start}>
          {#each block.items as item, itemIndex (itemIndex)}
            <li class="cv-body1">{@render renderBlocks(item)}</li>
          {/each}
        </ol>
      {:else}
        <ul class="my-2 list-disc ps-8">
          {#each block.items as item, itemIndex (itemIndex)}
            <li class="cv-body1">{@render renderBlocks(item)}</li>
          {/each}
        </ul>
      {/if}
    {:else if block.type === "code"}
      <pre
        class="my-2 overflow-x-auto rounded-(--cv-radius) bg-(--cv-action-hover) p-3 font-mono text-sm"><code
          >{block.text}</code
        ></pre>
    {:else if block.type === "quote"}
      <blockquote class="cv-text-secondary my-2 border-s-4 border-(--cv-divider) ps-4">
        {@render renderBlocks(block.children)}
      </blockquote>
    {:else if block.type === "rule"}
      <hr class="cv-divider my-4" />
    {:else if block.type === "details"}
      <details
        class="my-2 rounded-(--cv-radius) border border-(--cv-divider) px-4 py-2"
        open={block.open}
      >
        <summary class="cv-subtitle1 cursor-pointer">{@render inlines(block.summary)}</summary>
        {@render renderBlocks(block.children)}
      </details>
    {/if}
  {/each}
{/snippet}

<div class={className}>
  {@render renderBlocks(blocks)}
</div>

<style>
  /* Links keep a fixed blue in both themes, underlined until hovered. */
  .md-link {
    color: #0052d9;
    text-decoration: underline;
  }

  .md-link:hover {
    text-decoration: none;
  }
</style>
