<script lang="ts">
  // Where Patreon sends a visitor back after they agreed (or not) to link it (DESIGN.md › My
  // support): finishes the link, then returns to the page they left, with My support open.
  import { onDestroy, onMount, tick } from "svelte";
  import { account } from "#lib/account/account.svelte.js";
  import { supporter } from "#lib/account/supporter.svelte.js";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { goToView } from "#lib/navigate.js";

  const text = useText();

  let left = false;
  onDestroy(() => {
    left = true;
  });

  const finish = async (): Promise<void> => {
    const query = new URLSearchParams(window.location.search);
    // The layout, mounted after its page, starts the account.
    await tick();
    // Without the account the link fails, which My support says.
    await account.start().catch(() => {});
    const from = await supporter.finishPatreon(query);
    // The visitor may have gone elsewhere meanwhile: leave them there.
    if (left) return;
    // Replaces this entry, so neither Back nor the history leads to Patreon's answer.
    await goToView(from, { replace: true });
    openLayer("supporter");
  };
  onMount(() => void finish());
</script>

<svelte:head
  ><title>{text().f("page.title", { page: text().t("support.mine") })}</title></svelte:head
>

<div class="mx-auto flex w-full max-w-3xl flex-col p-4 lg:p-8">
  <h1 class="sr-only">{text().t("support.mine")}</h1>
  <div class="lanes h-24 border border-line bg-surf" aria-busy="true"></div>
</div>
