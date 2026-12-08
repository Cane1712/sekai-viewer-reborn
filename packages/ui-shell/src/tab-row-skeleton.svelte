<script lang="ts">
  /**
   * Loading placeholder of a `tabs tabs-border` row: the 44px row with its bottom border and
   * one label block per tab (`tab px-4`), the first one full strength like the active tab.
   * Decorative; the surrounding region owns the loading status.
   */
  let { count }: { count: number } = $props();
</script>

<div
  aria-hidden="true"
  class="flex h-11 gap-8 overflow-hidden border-b border-(--archive-border-subtle) px-4"
>
  {#each Array.from({ length: count }, (_, index) => index) as index (index)}
    <div class={`skeleton my-3 h-5 w-20 shrink-0 rounded ${index > 0 ? "opacity-60" : ""}`}></div>
  {/each}
</div>
