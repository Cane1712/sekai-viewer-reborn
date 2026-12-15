<!-- The root level starts open, nested objects and arrays start closed. -->
<script lang="ts">
  import JsonTree from "./JsonTree.svelte";

  type Props = { value: unknown; name?: string; depth?: number };

  let { value, name, depth = 0 }: Props = $props();

  // Children render only once a node is opened, so a large asset stays cheap to show.
  // svelte-ignore state_referenced_locally
  let open = $state(depth === 0);

  const isContainer = $derived(value !== null && typeof value === "object");
  const entries = $derived(
    isContainer
      ? Array.isArray(value)
        ? value.map((item, index) => [String(index), item] as const)
        : Object.entries(value as Record<string, unknown>)
      : []
  );
  const brackets = $derived(Array.isArray(value) ? ["[", "]"] : ["{", "}"]);
  const valueClass = $derived(
    typeof value === "string"
      ? "json-tree__string"
      : typeof value === "number" || typeof value === "boolean" || value === null
        ? "json-tree__literal"
        : ""
  );
  const printed = $derived(typeof value === "string" ? JSON.stringify(value) : String(value));
</script>

{#if isContainer}
  <details
    class="json-tree__node"
    {open}
    ontoggle={(event) => (open = (event.currentTarget as HTMLDetailsElement).open)}
  >
    <summary>
      {#if name !== undefined}<span class="json-tree__key">{name}:</span>{/if}
      <span>{brackets[0]}</span><span class="json-tree__count cv-text-secondary"
        >{entries.length}</span
      ><span>{brackets[1]}</span>
    </summary>
    {#if open}
      <div class="json-tree__children">
        {#each entries as [key, child] (key)}
          <JsonTree value={child} name={key} depth={depth + 1} />
        {/each}
      </div>
    {/if}
  </details>
{:else}
  <div class="json-tree__leaf">
    {#if name !== undefined}<span class="json-tree__key">{name}:</span>{/if}
    <span class={valueClass}>{printed}</span>
  </div>
{/if}

<style>
  .json-tree__node,
  .json-tree__leaf {
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 0.8125rem;
    line-height: 1.5;
    overflow-wrap: anywhere;
  }

  .json-tree__node > summary {
    cursor: pointer;
  }

  .json-tree__children {
    padding-left: 1.25rem;
  }

  .json-tree__leaf {
    padding-left: 1rem;
  }

  .json-tree__key {
    margin-right: 0.35rem;
    color: var(--cv-text-secondary);
  }

  .json-tree__count {
    margin: 0 0.25rem;
    font-size: 0.75rem;
  }

  .json-tree__string {
    color: var(--cv-success);
  }

  .json-tree__literal {
    color: var(--cv-primary);
  }
</style>
