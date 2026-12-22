<script lang="ts">
  // Settings › Account (DESIGN.md › Account): while signed in, the way to Keycloak's page where
  // passkeys are added and removed.
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import passkeyIcon from "@iconify-icons/mdi/fingerprint";
  import { account } from "#lib/account/account.svelte.js";
  import Icon from "#lib/components/Icon.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";

  const text = useText();
</script>

{#if account.profile}
  <button
    type="button"
    class="press flex min-h-14 w-full items-center gap-3 bg-surf px-3 py-2 text-left hover:text-hi"
    use:hit
    onclick={account.openPasskeys}
  >
    <Icon icon={passkeyIcon} class="shrink-0 text-hi" />
    <span class="min-w-0 flex-1 text-sm font-bold">{text().t("account.passkeys")}</span>
    <Icon icon={chevronRight} class="text-muted" />
  </button>
{/if}
