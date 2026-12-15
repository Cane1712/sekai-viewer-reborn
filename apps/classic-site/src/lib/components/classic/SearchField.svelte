<!-- Reports the text after typing pauses and on Enter. Pass a shared `search` to keep the toolbar
     field and the filter panel field in step. -->
<script lang="ts">
  import Icon from "@iconify/svelte";
  import { classicIcon, TextField } from "@platform/ui-classic";
  import { onDestroy } from "svelte";
  import { ListSearch } from "./list-search.svelte.js";

  type Props = {
    /** The committed text (from the URL); unused when `search` is given. */
    value?: string;
    /** Reports the text; unused when `search` is given. */
    onsearch?: (value: string) => void;
    search?: ListSearch;
    label: string;
    /** Shown in the empty field (the toolbar field, which has no row caption). */
    placeholder?: string;
    /** The clear button's name; without it the field has no clear button. */
    clearLabel?: string;
    delay?: number;
    fullWidth?: boolean;
    /** Title search fields keep a 200px minimum. */
    minWidth?: string;
    class?: string;
  };

  let {
    value = "",
    onsearch,
    search,
    label,
    placeholder,
    clearLabel,
    delay = 500,
    fullWidth = true,
    minWidth,
    class: className = ""
  }: Props = $props();

  // svelte-ignore state_referenced_locally
  const own = search
    ? null
    : new ListSearch(
        () => value,
        (text) => onsearch?.(text),
        delay
      );
  const state = $derived(search ?? own!);

  onDestroy(() => own?.cancel());
</script>

<div class={className} style:min-width={minWidth}>
  <TextField
    bind:value={() => state.text, (text) => (state.text = String(text ?? ""))}
    size="small"
    {fullWidth}
    {placeholder}
    aria-label={label}
    type="search"
    class="cv-search-field"
    oninput={state.schedule}
    onkeydown={(event: KeyboardEvent) => {
      if (event.key === "Enter") state.commit();
    }}
  >
    {#snippet endAdornment()}
      {#if clearLabel && state.text !== ""}
        <button
          type="button"
          class="cv-icon-button cv-icon-button--small"
          aria-label={clearLabel}
          title={clearLabel}
          onclick={state.clear}
        >
          <Icon icon={classicIcon("mdi:close")} width="20" height="20" aria-hidden="true" />
        </button>
      {/if}
    {/snippet}
  </TextField>
</div>

<style>
  /* The clear button replaces the browser's own one of a search input. */
  :global(.cv-search-field input[type="search"]::-webkit-search-cancel-button) {
    appearance: none;
  }
</style>
