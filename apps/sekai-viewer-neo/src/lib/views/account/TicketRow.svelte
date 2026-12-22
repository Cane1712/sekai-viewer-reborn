<script lang="ts">
  // One unused ticket in My support (DESIGN.md › My support): use it, or take out a code to give
  // away, shown until the sheet closes. What cannot be undone is asked once in place.
  import { problemOf, supporter } from "#lib/account/supporter.svelte.js";
  import Button from "#lib/components/content/Button.svelte";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import type { SupporterTicket } from "#lib/support/entitlements.js";
  import SupporterBadge from "#lib/support/SupporterBadge.svelte";
  import { RowSteps } from "./row-steps.svelte.js";

  let { ticket, onused }: { ticket: SupporterTicket; onused: () => void } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();

  let row = $state<HTMLElement>();
  let code = $state("");
  let copied = $state<"no" | "yes" | "failed">("no");
  /** It was used or taken back elsewhere: there is nothing left to do with it. */
  let gone = $state(false);
  const steps = new RowSteps<"none" | "use" | "code">("none", () => row);
  const { step, busy, problem } = $derived(steps);

  const run = (ask: () => Promise<void>, done: () => unknown): void => {
    const asked = async (): Promise<void> => {
      try {
        await ask();
      } catch (error) {
        gone = problemOf(error) === "UNKNOWN_TICKET";
        throw error;
      }
    };
    void steps.run(asked, done, { other: "support.ticket.problem.other" });
  };
  const use = (): void => run(() => supporter.useTicket(ticket.id), onused);
  const take = (): void => {
    // The code shown may stop working even if the answer with the new one is lost.
    code = "";
    copied = "no";
    run(
      async () => {
        code = await supporter.ticketCode(ticket.id);
      },
      () => steps.show("none")
    );
  };
  const copy = async (): Promise<void> => {
    try {
      await navigator.clipboard.writeText(code);
      copied = "yes";
    } catch {
      copied = "failed";
    }
  };
</script>

{#snippet confirm(ask: string, label: string, run: () => void)}
  <p class="text-sm font-bold">{ask}</p>
  <div class="flex gap-2">
    <button
      type="button"
      class="press min-h-11 px-4 text-sm font-bold hover:text-hi"
      disabled={busy}
      data-cancel
      onclick={() => steps.cancel("none")}>{t("settings.data.cancel")}</button
    >
    <Button size="lg" variant="primary" {busy} disabled={busy} onclick={run}>{label}</Button>
  </div>
{/snippet}

<li bind:this={row} class="flex min-h-14 flex-col justify-center gap-3 bg-surf px-3 py-2">
  {#if code && !gone}
    <div class="flex items-center gap-3">
      <span
        id={`${id}-code`}
        class="min-w-0 flex-1 font-mono text-base font-bold break-all select-all">{code}</span
      >
      <Button size="lg" aria-describedby={`${id}-code`} onclick={copy}
        ><span aria-live="polite"
          >{t(
            copied === "yes" ? "share.copied" : copied === "no" ? "share.copy" : "share.copyFailed"
          )}</span
        ></Button
      >
    </div>
  {/if}
  <div class="flex flex-wrap items-center gap-3">
    <SupporterBadge level={ticket.level} size={24} />
    <span id={`${id}-ticket`} class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="text-sm font-bold">{text().f("support.ticket.days", { days: ticket.days })}</span
      >
      <span class="font-mono text-xs text-muted"
        >{text().f("support.ticket.until", {
          date: formatDate(Date.parse(ticket.expiresAt), text().locale, displayTimeZone.current)
        })}</span
      >
    </span>
    {#if step === "none" && !gone}
      <div class="flex gap-2">
        <Button
          size="lg"
          {busy}
          disabled={busy}
          data-step="code"
          aria-describedby={`${id}-ticket`}
          onclick={() => (ticket.hasCode ? void steps.show("code", "[data-cancel]") : take())}
          >{t(ticket.hasCode ? "support.ticket.newCode" : "support.ticket.code")}</Button
        >
        <Button
          size="lg"
          variant="primary"
          disabled={busy}
          data-step="use"
          aria-describedby={`${id}-ticket`}
          onclick={() => steps.show("use", "[data-cancel]")}>{t("support.ticket.use")}</Button
        >
      </div>
    {/if}
  </div>
  {#if step === "use" && !gone}
    {@render confirm(
      t(ticket.hasCode ? "support.ticket.useAskCode" : "support.ticket.useAsk"),
      t("support.ticket.use"),
      use
    )}
  {:else if step === "code" && !gone}
    {@render confirm(t("support.ticket.newCodeAsk"), t("support.ticket.newCode"), take)}
  {/if}
  {#if problem}<p class="text-xs font-bold text-now" role="alert">{t(problem)}</p>{/if}
</li>
