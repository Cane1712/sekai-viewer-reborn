<script lang="ts">
  // A ticket on the admin page: what it is, a new code while it is unused, and taking it back.
  import { problemOf } from "#lib/account/supporter.svelte.js";
  import { adminApi, type AdminTicket } from "#lib/admin/admin-api.js";
  import Button from "#lib/components/content/Button.svelte";
  import { formatDate } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import SupporterBadge from "#lib/support/SupporterBadge.svelte";
  import AskRow from "#lib/views/account/AskRow.svelte";
  import CodeLine from "#lib/views/account/CodeLine.svelte";
  import { RowSteps } from "#lib/views/account/row-steps.svelte.js";
  import type { TicketChanges } from "./ticket-changes.svelte.js";

  let {
    ticket,
    changes,
    onchanged
  }: { ticket: AdminTicket; changes: TicketChanges; onchanged: () => void } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();
  const date = (time: string): string =>
    formatDate(Date.parse(time), text().locale, displayTimeZone.current);

  let row = $state<HTMLElement>();
  const { code: made, revoked } = $derived(changes.of(ticket.id));
  /** It was used or taken back elsewhere since it was read. */
  let gone = $state(false);
  const steps = new RowSteps<"none" | "code" | "revoke">("none", () => row);
  const { step, busy, problem } = $derived(steps);

  const current = $derived(revoked ? "revoked" : ticket.state);
  /** The code made here, while the ticket can still be used. */
  const code = $derived(current === "unused" && !gone ? made : "");
  const source = $derived(
    ticket.source === "manual"
      ? t("admin.ticket.manual")
      : ticket.source === "afdian"
        ? t("support.afdian")
        : "Ko-fi"
  );
  const facts = $derived(
    [
      source,
      date(ticket.createdAt),
      current === "revoked"
        ? ""
        : text().f(current === "unused" ? "support.ticket.until" : "support.until", {
            date: date(ticket.until)
          }),
      ticket.sentAt ? text().f("admin.ticket.sent", { date: date(ticket.sentAt) }) : "",
      ticket.payer ?? ""
    ].filter(Boolean)
  );

  const run = (change: () => Promise<void>): void => {
    const ask = async (): Promise<void> => {
      try {
        await change();
      } catch (error) {
        if (problemOf(error) !== "NOTHING_TO_CHANGE") throw error;
        gone = true;
      } finally {
        // Also after a failure: only the answer may have been lost.
        onchanged();
      }
    };
    const done = (): Promise<void> => steps.show("none", code ? "button" : "[data-facts]");
    void steps.run(ask, done, { other: "support.ticket.problem.other" });
  };
  const newCode = (): void => {
    // The code shown may stop working even if the answer with the new one is lost.
    changes.setCode(ticket.id, "");
    run(async () => changes.setCode(ticket.id, await adminApi.newCode(ticket.id)));
  };
  const revoke = (): void =>
    run(async () => {
      await adminApi.revoke(ticket.id);
      changes.revoke(ticket.id);
    });
</script>

<li bind:this={row} class="flex min-h-14 flex-col justify-center gap-3 bg-surf px-3 py-2">
  {#if code}<CodeLine {code} />{/if}
  <div class="flex flex-wrap items-center gap-3">
    <SupporterBadge level={ticket.level} size={24} />
    <span
      id={`${id}-ticket`}
      class="flex min-w-40 flex-1 flex-col gap-0.5 outline-none"
      tabindex="-1"
      data-facts
    >
      <span class="text-sm font-bold"
        >{text().f("support.ticket.days", { days: ticket.days })} · {t(
          `admin.ticket.state.${current}`
        )}</span
      >
      <span class="font-mono text-xs wrap-break-word text-muted">{facts.join(" · ")}</span>
    </span>
    {#if step === "none" && !gone && (current === "unused" || current === "used")}
      <div class="flex gap-2">
        {#if current === "unused"}
          <Button
            size="lg"
            {busy}
            disabled={busy}
            data-step="code"
            aria-describedby={`${id}-ticket`}
            onclick={() =>
              ticket.hasCode || code ? void steps.show("code", "[data-cancel]") : newCode()}
            >{t("support.ticket.newCode")}</Button
          >
        {/if}
        <Button
          size="lg"
          disabled={busy}
          data-step="revoke"
          aria-describedby={`${id}-ticket`}
          onclick={() => steps.show("revoke", "[data-cancel]")}>{t("admin.revoke")}</Button
        >
      </div>
    {/if}
  </div>
  {#if step !== "none"}
    {@const taking = step === "revoke"}
    <AskRow
      ask={t(
        !taking
          ? "support.ticket.newCodeAsk"
          : current === "unused"
            ? "admin.revokeAskUnused"
            : "admin.revokeAsk"
      )}
      label={t(taking ? "admin.revoke" : "support.ticket.newCode")}
      {busy}
      onconfirm={taking ? revoke : newCode}
      oncancel={() => steps.cancel("none")}
    />
  {/if}
  {#if gone || problem}
    <p class="text-xs font-bold text-now" role="alert">{t(problem ?? "admin.problem.gone")}</p>
  {/if}
</li>
