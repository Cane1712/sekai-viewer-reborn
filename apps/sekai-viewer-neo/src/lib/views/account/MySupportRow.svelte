<script lang="ts">
  // Settings › Account (DESIGN.md › My support): while signed in, the way to My support, with
  // the end of what is running.
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import heartIcon from "@iconify-icons/mdi/heart-outline";
  import { account } from "#lib/account/account.svelte.js";
  import { supporter } from "#lib/account/supporter.svelte.js";
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { hit } from "#lib/motion/hit.js";
  import SupportEnd from "./SupportEnd.svelte";

  const text = useText();
</script>

{#if account.profile}
  <button
    type="button"
    class="press flex min-h-14 w-full items-center gap-3 bg-surf px-3 py-2 text-left hover:text-hi"
    use:hit
    onclick={() => openLayer("supporter")}
  >
    <Icon icon={heartIcon} class="shrink-0 text-hi" />
    <span class="min-w-0 flex-1 text-sm font-bold">{text().t("support.mine")}</span>
    {#if supporter.level}<SupportEnd />{/if}
    <Icon icon={chevronRight} class="shrink-0 text-muted" />
  </button>
{/if}
