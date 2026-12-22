<script lang="ts">
  // Finds tickets and Ko-fi memberships by what a payer can name.
  import { adminApi, type Found } from "#lib/admin/admin-api.js";
  import Button from "#lib/components/content/Button.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import { useText } from "#lib/i18n/context.js";
  import { RowSteps } from "#lib/views/account/row-steps.svelte.js";
  import MemberRow from "./MemberRow.svelte";
  import SupportTicketRow from "./SupportTicketRow.svelte";
  import { fieldClass } from "./field.js";
  import type { TicketChanges } from "./ticket-changes.svelte.js";

  let { changes, onchanged }: { changes: TicketChanges; onchanged: () => void } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const id = $props.id();

  let query = $state("");
  let found = $state.raw<Found | null>(null);
  let row = $state<HTMLElement>();
  const steps = new RowSteps<"none">("none", () => row);
  const { busy, problem } = $derived(steps);

  const find = (event: SubmitEvent): void => {
    event.preventDefault();
    // The rows do not name the payer: never leave them under another query.
    found = null;
    const ask = async (): Promise<void> => {
      found = await adminApi.find(query.trim());
    };
    // The button was disabled meanwhile.
    const done = (): Promise<void> => steps.show("none", "input:focus, [type=submit]");
    void steps.run(ask, done, { other: "support.ticket.problem.other" });
  };
</script>

<RowList>
  <li bind:this={row} class="bg-surf p-3">
    <form class="flex flex-col gap-2" onsubmit={find} novalidate>
      <label for={`${id}-query`} class="text-xs font-bold">{t("admin.find.field")}</label>
      <div class="flex gap-2">
        <input
          id={`${id}-query`}
          class={fieldClass}
          type="text"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          maxlength="200"
          aria-invalid={problem !== null}
          aria-describedby={problem ? `${id}-problem` : undefined}
          bind:value={query}
        />
        <Button type="submit" size="lg" {busy} disabled={busy || query.trim() === ""}
          >{t("admin.find.go")}</Button
        >
      </div>
      {#if problem}
        <p id={`${id}-problem`} class="text-xs font-bold text-now" role="alert">{t(problem)}</p>
      {/if}
      <p
        class={[
          "text-sm text-muted",
          found?.tickets.length === 0 && found.members.length === 0 ? "" : "sr-only"
        ]}
        role="status"
      >
        {found
          ? text().f("admin.find.count", { count: found.tickets.length + found.members.length })
          : ""}
      </p>
    </form>
  </li>
  {#each found?.members ?? [] as member (member.key)}
    <MemberRow {member} {onchanged} />
  {/each}
  {#each found?.tickets ?? [] as ticket (ticket.id)}
    <SupportTicketRow {ticket} {changes} {onchanged} />
  {/each}
</RowList>
