<script lang="ts">
  // Where the message with a supporter code sends its reader (DESIGN.md › My support): Me, with
  // My support and its code field open. Signing in there comes back here.
  import { onMount } from "svelte";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { goToView } from "#lib/navigate.js";

  const text = useText();
  onMount(() => {
    void goToView("/me", { replace: true }).then(() => {
      // Not when the visitor went elsewhere meanwhile.
      if (window.location.pathname === "/me") openLayer("supporter");
    });
  });
</script>

<svelte:head
  ><title>{text().f("page.title", { page: text().t("support.mine") })}</title></svelte:head
>

<div class="mx-auto flex w-full max-w-3xl flex-col p-4 lg:p-8">
  <h1 class="sr-only">{text().t("support.mine")}</h1>
  <div class="lanes h-24 border border-line bg-surf" aria-busy="true"></div>
</div>
