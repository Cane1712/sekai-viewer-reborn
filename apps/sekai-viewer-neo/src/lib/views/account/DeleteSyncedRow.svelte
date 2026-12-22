<script lang="ts">
  // Settings › Account (DESIGN.md › Account): while signed in, deletes the data kept with the
  // account. It asks once in place, then signs out.
  import { tick } from "svelte";
  import deleteIcon from "@iconify-icons/mdi/cloud-off-outline";
  import { account } from "#lib/account/account.svelte.js";
  import Icon from "#lib/components/Icon.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import { useText } from "#lib/i18n/context.js";

  const text = useText();
  const t = (key: string): string => text().t(key);

  /** The account the question is open for: another one signed in meanwhile was not asked. */
  let askingFor = $state<string | null>(null);
  const busy = $derived(account.deletion === "busy");
  const failed = $derived(account.deletion === "failed");

  const asking = $derived(busy || failed || askingFor === account.profile?.sub);

  let row = $state<HTMLElement>();

  /** Opens or closes the question, with the focus on its first button. */
  const ask = async (open: boolean): Promise<void> => {
    account.deletion = "idle";
    askingFor = open ? (account.profile?.sub ?? null) : null;
    await tick();
    row?.querySelector("button")?.focus();
  };
</script>

{#if account.profile}
  <div bind:this={row} class="flex min-h-14 flex-col justify-center gap-2 bg-surf px-3 py-2">
    <div class="flex items-center gap-3">
      <Icon icon={deleteIcon} class="shrink-0 text-hi" />
      <span class="min-w-0 flex-1 text-sm font-bold">{t("account.delete")}</span>
      {#if !asking}
        <Button size="lg" onclick={() => ask(true)}>{t("account.deleteAsk")}</Button>
      {/if}
    </div>
    {#if asking}
      <p class="text-sm font-bold">{t("account.deleteConfirm")}</p>
      <p class={failed ? "text-xs font-bold text-now" : "sr-only"} role="status">
        {failed ? t("account.deleteFailed") : ""}
      </p>
      <div class="flex gap-2">
        <button
          type="button"
          class="press min-h-11 px-4 text-sm font-bold hover:text-hi"
          disabled={busy}
          onclick={() => ask(false)}>{t("settings.data.cancel")}</button
        >
        <Button variant="primary" size="lg" {busy} disabled={busy} onclick={account.deleteSynced}
          >{t(failed ? "account.deleteRetry" : "account.deleteConfirmButton")}</Button
        >
      </div>
    {/if}
  </div>
{/if}
