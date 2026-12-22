<script lang="ts">
  // Settings › Account and Me › Settings (DESIGN.md › Account): "Sign in" while signed out; the
  // name (with the supporter badge), the sync's state and "Sign out" while signed in. Rendered only where sign-in is set up.
  import accountIcon from "@iconify-icons/mdi/account-circle";
  import signInIcon from "@iconify-icons/mdi/account-circle-outline";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import { account } from "#lib/account/account.svelte.js";
  import { supporter } from "#lib/account/supporter.svelte.js";
  import Icon from "#lib/components/Icon.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import { formatTime } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { hit } from "#lib/motion/hit.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import SupporterBadge from "#lib/support/SupporterBadge.svelte";

  /** The page to come back to after signing in, when not this one. */
  let { returnTo }: { returnTo?: string } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);

  const syncLine = $derived.by(() => {
    if (account.status === "syncing") return t("account.syncing");
    if (account.status === "failed") return t("account.syncFailed");
    if (account.syncedAt !== null) {
      return text().f("account.synced", {
        time: formatTime(account.syncedAt, text().locale, displayTimeZone.current)
      });
    }
    return "";
  });
</script>

{#snippet name(value: string)}
  <span class="flex min-w-0 items-center gap-1.5">
    <span class="truncate text-sm font-bold">{value}</span>
    {#if supporter.level}<SupporterBadge level={supporter.level} />{/if}
  </span>
{/snippet}

{#if account.profile}
  <div class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2">
    <Icon icon={accountIcon} class="shrink-0 text-hi" />
    {#if account.status === "failed"}
      <!-- A failed sync: the whole block tries again. -->
      <button
        type="button"
        class="press flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 text-left"
        onclick={account.syncNow}
      >
        {@render name(account.profile.name)}
        <span class="text-xs font-bold text-now underline underline-offset-2" role="status"
          >{syncLine}</span
        >
      </button>
    {:else}
      <span class="flex min-w-0 flex-1 flex-col gap-0.5">
        {@render name(account.profile.name)}
        <span class="text-xs text-muted" role="status">{syncLine}</span>
      </span>
    {/if}
    <Button size="lg" onclick={account.signOut}>{t("account.signOut")}</Button>
  </div>
{:else}
  <button
    type="button"
    class="press flex min-h-14 w-full items-center gap-3 bg-surf px-3 py-2 text-left hover:text-hi"
    use:hit
    onclick={() => account.signIn(returnTo)}
  >
    <Icon icon={signInIcon} class="shrink-0 text-hi" />
    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="text-sm font-bold">{t("account.signIn")}</span>
      {#if account.signInFailed}
        <span class="text-xs font-bold text-now" role="status">{t("account.signInFailed")}</span>
      {:else if account.deletion === "failed"}
        <!-- The sign-in had run out, so the row that asked is gone with it. -->
        <span class="text-xs font-bold text-now" role="status">{t("account.deleteFailed")}</span>
      {/if}
    </span>
    <Icon icon={chevronRight} class="text-muted" />
  </button>
{/if}
