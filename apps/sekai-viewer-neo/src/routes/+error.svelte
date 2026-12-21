<script lang="ts">
  import Button from "#lib/components/content/Button.svelte";
  import { page } from "$app/state";
  import { useText } from "#lib/i18n/context.js";

  const text = useText();
  const unexpected = $derived(page.status >= 500);
  const currentUrl = $derived(`${page.url.pathname}${page.url.search}`);
</script>

<svelte:head>
  <title>{text().f("page.title", { page: String(page.status) })}</title>
</svelte:head>

<div class="px-4 pt-6 lg:px-8 lg:pt-10">
  <div class="flex max-w-xl flex-col gap-3 border-l-[6px] border-hi bg-surf p-5">
    <span class="font-mono text-xs text-muted">{page.status}</span>
    <h1 class="text-2xl font-black">
      {unexpected ? text().t("error.title") : text().t("error.notFoundTitle")}
    </h1>
    <p class="text-sm text-muted">
      {unexpected ? text().t("error.description") : text().t("error.notFoundDescription")}
    </p>
    {#if page.error?.errorId}
      <p class="font-mono text-xs text-muted">
        {text().f("error.reference", { id: page.error.errorId })}
      </p>
    {/if}
    <div class="mt-2 flex flex-wrap gap-2">
      <Button variant="primary" size="lg" href="/">{text().t("shared.action.backToHome")}</Button>
      {#if unexpected}
        <Button size="lg" href={currentUrl} data-sveltekit-reload
          >{text().t("shared.action.retry")}</Button
        >
      {/if}
    </div>
  </div>
</div>
