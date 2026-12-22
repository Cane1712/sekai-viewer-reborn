<script lang="ts">
  // Settings › Account (DESIGN.md › Admin): the way to /admin, for who has the role.
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import shieldIcon from "@iconify-icons/mdi/shield-account-outline";
  import { account } from "#lib/account/account.svelte.js";
  import Icon from "#lib/components/Icon.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  import { useText } from "#lib/i18n/context.js";

  const text = useText();
</script>

{#if account.admin}
  <a href="/admin" class={rowClass("lg", true)}>
    <Icon icon={shieldIcon} class="shrink-0 text-hi" />
    <span class="min-w-0 flex-1 text-sm font-bold">{text().t("admin.title")}</span>
    <Icon icon={chevronRight} class="shrink-0 text-muted" />
  </a>
{/if}
