<script lang="ts">
  // Admin (DESIGN.md › Admin): the codes that never arrived, finding and ending support, a ticket
  // made by hand and the record. sekai-api answers the first question only to an admin.
  import { untrack } from "svelte";
  import { account } from "#lib/account/account.svelte.js";
  import { problemOf } from "#lib/account/supporter.svelte.js";
  import { adminApi, type AdminTicket } from "#lib/admin/admin-api.js";
  import Empty from "#lib/components/content/Empty.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { useText } from "#lib/i18n/context.js";
  import AccountRow from "#lib/views/account/AccountRow.svelte";
  import FindSupport from "./FindSupport.svelte";
  import NewTicket from "./NewTicket.svelte";
  import Records from "./Records.svelte";
  import Retry from "./Retry.svelte";
  import SupportTicketRow from "./SupportTicketRow.svelte";
  import { TicketChanges } from "./ticket-changes.svelte.js";

  const text = useText();
  const t = (key: string): string => text().t(key);

  let undelivered = $state.raw<readonly AdminTicket[] | null>(null);
  /** Why the page cannot be shown (an error code, "" without one). */
  let problem = $state<string | null>(null);
  /** Goes up with every change made here: the record is read again. */
  let changes = $state(0);
  const changed = (): void => void (changes += 1);
  const ticketChanges = new TicketChanges();

  let asked = 0;
  const load = async (): Promise<void> => {
    const turn = ++asked;
    problem = null;
    undelivered = null;
    ticketChanges.clear();
    try {
      const tickets = await adminApi.undelivered();
      if (turn === asked) undelivered = tickets;
    } catch (error) {
      if (turn === asked) problem = problemOf(error);
    }
  };
  const sub = $derived(account.profile?.sub);
  $effect(() => {
    if (sub) untrack(() => void load());
  });
</script>

<div data-reveal class="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 lg:p-8">
  <h1 class="sr-only">{t("admin.title")}</h1>
  {#if account.enabled && !account.profile}
    <RowList as="div"><AccountRow /></RowList>
  {:else if !account.enabled || problem === "NOT_ADMIN"}
    <Empty>{t("admin.notAdmin")}</Empty>
  {:else if problem !== null}
    <RowList as="div"><Retry onclick={load} /></RowList>
  {:else if undelivered === null}
    <div class="lanes h-24 border border-line bg-surf" aria-busy="true"></div>
  {:else}
    {#if undelivered.length > 0}
      <Section title={t("admin.undelivered")}>
        <RowList>
          {#each undelivered as ticket (ticket.id)}
            <SupportTicketRow {ticket} changes={ticketChanges} onchanged={changed} />
          {/each}
        </RowList>
      </Section>
    {/if}
    <Section title={t("admin.find")}
      ><FindSupport changes={ticketChanges} onchanged={changed} /></Section
    >
    <Section title={t("admin.newTicket")}><NewTicket onchanged={changed} /></Section>
    <Section title={t("admin.records")}><Records {changes} /></Section>
  {/if}
</div>
