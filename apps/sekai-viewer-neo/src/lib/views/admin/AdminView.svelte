<script lang="ts">
  // Admin (DESIGN.md › Admin): the tickets (codes that never arrived, finding support, one made
  // by hand), the polls, the public supporters and the record. sekai-api answers the first question only to an admin.
  import { untrack } from "svelte";
  import { account } from "#lib/account/account.svelte.js";
  import { problemOf } from "#lib/account/supporter.svelte.js";
  import { adminApi, type AdminTicket } from "#lib/admin/admin-api.js";
  import Empty from "#lib/components/content/Empty.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import Tabs from "#lib/components/content/Tabs.svelte";
  import { useText } from "#lib/i18n/context.js";
  import AccountRow from "#lib/views/account/AccountRow.svelte";
  import AdminPolls from "./AdminPolls.svelte";
  import AdminSupporters from "./AdminSupporters.svelte";
  import FindSupport from "./FindSupport.svelte";
  import NewTicket from "./NewTicket.svelte";
  import Records from "./Records.svelte";
  import RetryRow from "#lib/views/account/RetryRow.svelte";
  import SupportTicketRow from "./SupportTicketRow.svelte";
  import { TicketChanges } from "./ticket-changes.svelte.js";

  const text = useText();
  const t = (key: string): string => text().t(key);

  let undelivered = $state.raw<readonly AdminTicket[] | null>(null);
  /** Why the page cannot be shown (an error code, "" without one). */
  let problem = $state<string | null>(null);
  const tabs = [
    { value: "tickets", labelKey: "admin.tickets" },
    { value: "polls", labelKey: "admin.polls" },
    { value: "supporters", labelKey: "admin.supporters" },
    { value: "records", labelKey: "admin.records" }
  ] as const;
  let tab = $state<(typeof tabs)[number]["value"]>("tickets");
  let pollsOpened = $state(false);
  const changes = new TicketChanges();

  let asked = 0;
  const load = async (): Promise<void> => {
    const turn = ++asked;
    problem = null;
    undelivered = null;
    changes.clear();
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
    <RowList as="div"><RetryRow onclick={load} /></RowList>
  {:else if undelivered === null}
    <div class="lanes h-24 border border-line bg-surf" aria-busy="true"></div>
  {:else}
    <Tabs
      label={t("admin.title")}
      idPrefix="admin-tab"
      tabs={tabs.map(({ value, labelKey }) => ({ value, label: t(labelKey) }))}
      value={tab}
      onchange={(value) => {
        tab = value;
        if (value === "polls") pollsOpened = true;
      }}
    />
    <!-- Stays while another tab is open: a code just made cannot be read again. -->
    <div
      role="tabpanel"
      aria-labelledby="admin-tab-tickets"
      class={["flex min-w-0 flex-col gap-6", tab !== "tickets" && "hidden"]}
    >
      {#if undelivered.length > 0}
        <Section title={t("admin.undelivered")}>
          <RowList>
            {#each undelivered as ticket (ticket.id)}
              <SupportTicketRow {ticket} {changes} />
            {/each}
          </RowList>
        </Section>
      {/if}
      <Section title={t("admin.find")}><FindSupport {changes} /></Section>
      <Section title={t("admin.newTicket")}><NewTicket /></Section>
    </div>
    <!-- Stays once opened: a poll may be half written. -->
    {#if pollsOpened}
      <div
        role="tabpanel"
        aria-labelledby="admin-tab-polls"
        class={["min-w-0", tab !== "polls" && "hidden"]}
      >
        <AdminPolls />
      </div>
    {/if}
    {#if tab === "supporters"}
      <div role="tabpanel" aria-labelledby="admin-tab-supporters" class="min-w-0">
        <AdminSupporters />
      </div>
    {/if}
    {#if tab === "records"}
      <div role="tabpanel" aria-labelledby="admin-tab-records" class="min-w-0"><Records /></div>
    {/if}
  {/if}
</div>
