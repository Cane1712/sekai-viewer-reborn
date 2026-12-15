<!-- With `search`, the text search sits in this row from lg up; below lg it is only in the filter
     panel (wrap that row in a `lg:hidden` element). CSS picks one, so nothing shifts on hydration. -->
<script lang="ts">
  import type { Snippet } from "svelte";
  import { onDestroy } from "svelte";
  import type { ListSearch } from "./list-search.svelte.js";
  import SearchField from "./SearchField.svelte";

  type Props = {
    start?: Snippet;
    end?: Snippet;
    /** The list's search state, shared with the filter panel's field. */
    search?: ListSearch;
    /** The search field's name, shown as its placeholder. */
    searchLabel?: string;
    clearLabel?: string;
    class?: string;
  };

  let { start, end, search, searchLabel = "", clearLabel, class: className = "" }: Props = $props();

  // The toolbar field lives as long as the page; a report still pending when it goes is dropped.
  onDestroy(() => search?.cancel());
</script>

<div class={["mb-2 flex flex-wrap items-start justify-between gap-2", className]}>
  <div class="flex flex-wrap items-center gap-2">
    {#if start}{@render start()}{/if}
  </div>
  <div class="ml-auto flex flex-wrap items-center gap-2">
    {#if search}
      <SearchField
        {search}
        label={searchLabel}
        placeholder={searchLabel}
        {clearLabel}
        class="hidden w-60 lg:block"
      />
    {/if}
    {#if end}{@render end()}{/if}
  </div>
</div>
