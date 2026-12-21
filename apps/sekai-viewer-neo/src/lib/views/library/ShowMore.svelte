<script lang="ts">
  // "Show more" under a paged list, with how many of the total are shown.
  import Button from "#lib/components/content/Button.svelte";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import type { MoreList } from "./more-list.svelte.js";

  let {
    list
  }: {
    list: Pick<MoreList<unknown>, "items" | "hasNext" | "loading" | "failed" | "total" | "more">;
  } = $props();
  const text = useText();
</script>

{#if list.hasNext || list.failed}
  <div class="flex flex-col items-center gap-1 py-2">
    <Button
      variant="secondary"
      size="lg"
      disabled={list.loading}
      busy={list.loading}
      onclick={() => void list.more()}
    >
      {text().t(list.loading ? "content.loadingMore" : "content.loadMore")}
      <span class="ml-1 font-mono text-xs text-muted"
        >{formatNumber(list.items.length, text().locale)} / {formatNumber(
          list.total,
          text().locale
        )}</span
      >
    </Button>
    {#if list.failed}
      <p class="text-xs text-muted" role="status">{text().t("library.loadFailed")}</p>
    {/if}
  </div>
{/if}
