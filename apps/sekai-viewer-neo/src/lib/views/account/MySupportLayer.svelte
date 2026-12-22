<script lang="ts">
  // My support (DESIGN.md › My support): the level and when it ends, my tickets with the code
  // field, then the supporter accounts to link and unlink. Signed out, the way to sign in.
  import { onDestroy, tick } from "svelte";
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import heartIcon from "@iconify-icons/mdi/heart-outline";
  import voteIcon from "@iconify-icons/mdi/vote-outline";
  import { account } from "#lib/account/account.svelte.js";
  import { problemKey, supporter } from "#lib/account/supporter.svelte.js";
  import Icon from "#lib/components/Icon.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import SheetBody from "#lib/components/content/SheetBody.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  import { useText } from "#lib/i18n/context.js";
  import { linkProviders } from "#lib/support/entitlements.js";
  import SupporterBadge from "#lib/support/SupporterBadge.svelte";
  import AccountRow from "./AccountRow.svelte";
  import HideRow from "./HideRow.svelte";
  import LinkRow from "./LinkRow.svelte";
  import RetryRow from "./RetryRow.svelte";
  import RedeemRow from "./RedeemRow.svelte";
  import { focusIsFree } from "./row-steps.svelte.js";
  import SupportEnd from "./SupportEnd.svelte";
  import TicketRow from "./TicketRow.svelte";

  const text = useText();
  const t = (key: string): string => text().t(key);

  // Asked for whenever someone is signed in here, also when the page opens with this layer.
  const sub = $derived(account.profile?.sub);
  $effect(() => {
    if (!sub) return;
    void supporter.loadLinks();
    void supporter.loadTickets();
  });
  // Said once: opening the sheet again does not repeat it.
  onDestroy(() => {
    supporter.patreonProblem = null;
  });

  /** The level's row, focused once a ticket was used: it then says what the visitor has. */
  let levelRow = $state<HTMLElement>();
  const showLevel = async (row?: HTMLElement): Promise<void> => {
    await tick();
    if (focusIsFree(row) || focusIsFree(levelRow)) levelRow?.focus();
  };

  /** The sites to link, and any linked one this deployment cannot link any more. */
  const providers = $derived(
    linkProviders.filter(
      (each) => supporter.links?.available.includes(each) || supporter.links?.linked.includes(each)
    )
  );
</script>

<SheetBody>
  {#if supporter.patreonProblem !== null}
    <p class="text-xs font-bold text-now" role="alert">
      Patreon · {t(problemKey(supporter.patreonProblem))}
    </p>
  {/if}
  {#if !account.profile}
    <RowList as="div"><AccountRow returnTo="/redeem" /></RowList>
  {:else}
    <RowList as="div">
      {#if supporter.level}
        <div
          class={[rowClass(), "outline-hi focus-visible:outline-2"]}
          bind:this={levelRow}
          tabindex="-1"
        >
          <SupporterBadge level={supporter.level} size={28} decorative />
          <span class="min-w-0 flex-1 text-sm font-bold"
            >{text().f("support.badge", { level: supporter.level })}</span
          >
          <SupportEnd />
        </div>
      {:else}
        <a href="/support" class={rowClass("lg", true)}>
          <Icon icon={heartIcon} class="shrink-0 text-hi" />
          <span class="min-w-0 flex-1 text-sm font-bold">{t("support.title")}</span>
          <Icon icon={chevronRight} class="shrink-0 text-muted" />
        </a>
      {/if}
      <a href="/vote" class={rowClass("lg", true)}>
        <Icon icon={voteIcon} class="shrink-0 text-hi" />
        <span class="min-w-0 flex-1 text-sm font-bold">{t("vote.title")}</span>
        <Icon icon={chevronRight} class="shrink-0 text-muted" />
      </a>
    </RowList>
    <Section title={t("support.tickets")}>
      <RowList>
        {#each supporter.tickets ?? [] as ticket (ticket.id)}
          <TicketRow {ticket} onused={showLevel} />
        {/each}
        {#if supporter.ticketsFailed}
          <li><RetryRow onclick={() => supporter.loadTickets()} /></li>
        {:else if !supporter.tickets}
          <li class="lanes h-14 bg-surf" aria-busy="true"></li>
        {/if}
        {#key sub}<RedeemRow onused={showLevel} />{/key}
      </RowList>
    </Section>
    <Section title={t("support.link.accounts")}>
      {#if supporter.links}
        <RowList>
          {#each providers as provider (provider)}
            <LinkRow {provider} linked={supporter.links.linked.includes(provider)} />
          {/each}
          {#if supporter.linksFailed}
            <li><RetryRow onclick={() => supporter.loadLinks()} /></li>
          {:else if supporter.links.linked.length > 0}
            <HideRow hidden={supporter.links.hidden} />
          {/if}
        </RowList>
      {:else if supporter.linksFailed}
        <RowList as="div">
          <RetryRow onclick={() => supporter.loadLinks()} />
        </RowList>
      {:else}
        <div class="lanes h-14 border border-line bg-surf" aria-busy="true"></div>
      {/if}
    </Section>
  {/if}
</SheetBody>
