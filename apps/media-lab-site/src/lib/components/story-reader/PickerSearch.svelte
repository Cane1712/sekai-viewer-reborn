<script lang="ts">
  import Icon from "@iconify/svelte";
  import { searchInputClass } from "./picker-styles";

  /** Search field of the story pickers (daisyUI input, 44px). */
  let {
    value = $bindable(""),
    label,
    class: className = ""
  }: { value?: string; label: string; class?: string } = $props();
</script>

<form
  role="search"
  class={`relative ${className}`}
  onsubmit={(event) => {
    event.preventDefault();
  }}
>
  <Icon
    icon="mdi:magnify"
    class="pointer-events-none absolute inset-s-3 top-1/2 z-10 size-5 -translate-y-1/2 opacity-60"
    aria-hidden="true"
  />
  <input type="search" class={searchInputClass} bind:value placeholder={label} aria-label={label} />
</form>
