<script lang="ts">
  // What a page shows until its content is built: its place in the site, nothing invented.
  import NoteLanes from "./NoteLanes.svelte";
  import { useText } from "#lib/i18n/context.js";

  let { titleKey }: { titleKey: string } = $props();
  const text = useText();
</script>

<svelte:head><title>{text().f("page.title", { page: text().t(titleKey) })}</title></svelte:head>

<div data-reveal class="px-4 pt-4 lg:px-8 lg:pt-8">
  <NoteLanes
    class="flex min-h-60 flex-col items-start justify-end border border-dashed border-line2"
  >
    <div class="relative flex flex-col gap-1 p-5">
      <h1 class="text-2xl font-black">{text().t(titleKey)}</h1>
      <p class="text-sm text-muted">{text().t("page.notBuilt")}</p>
    </div>
  </NoteLanes>
</div>
