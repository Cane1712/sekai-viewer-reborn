<script lang="ts">
  // Vote (`/vote`, DESIGN.md › Vote): the open polls, then the way to vote for who cannot yet,
  // then the closed ones. Everyone sees the counts.
  import chevronRight from "@iconify-icons/mdi/chevron-right";
  import heartIcon from "@iconify-icons/mdi/heart-outline";
  import { onMount, untrack } from "svelte";
  import { account } from "#lib/account/account.svelte.js";
  import { supporter } from "#lib/account/supporter.svelte.js";
  import Icon from "#lib/components/Icon.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import { rowClass } from "#lib/components/content/row.js";
  import { useText } from "#lib/i18n/context.js";
  import type { Poll } from "#lib/polls/polls.js";
  import { PollVotes } from "#lib/polls/votes.svelte.js";
  import AccountRow from "#lib/views/account/AccountRow.svelte";
  import RetryRow from "#lib/views/account/RetryRow.svelte";
  import { useClock } from "#lib/views/now/clock.svelte.js";
  import PollCard from "./PollCard.svelte";

  let { polls, now: loadedAt }: { polls: readonly Poll[] | null; now: number } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);

  const votes = new PollVotes(untrack(() => polls));
  onMount(() => votes.start());
  // Asked for whenever someone is signed in here, and again when their level changes.
  const sub = $derived(account.profile?.sub);
  const level = $derived(supporter.level ?? 0);
  $effect(() => {
    void votes.loadMine(sub, level);
  });

  const clock = useClock(() => loadedAt);
  const isOpen = (poll: Poll): boolean => Date.parse(poll.closesAt) > clock.current;
  const open = $derived(votes.polls?.filter(isOpen) ?? []);
  const closed = $derived(votes.polls?.filter((poll) => !isOpen(poll)) ?? []);
</script>

{#snippet card(poll: Poll, opened: boolean)}
  <!-- A new account starts from its own votes. -->
  {#key sub}
    <PollCard
      {poll}
      open={opened}
      now={clock.current}
      mine={votes.mine?.get(poll.id) ?? null}
      supporting={level > 0 && votes.mineLevel === level}
      oncast={(cast) => votes.cast(poll.id, cast)}
      onstale={() => {
        // In this order: votes that arrived all the same must not be counted twice.
        void votes.loadMine(sub, level).then(() => votes.refresh());
      }}
    />
  {/key}
{/snippet}

<div data-reveal class="mx-auto flex w-full max-w-3xl flex-col gap-6 p-4 lg:p-8">
  <h1 class="sr-only">{t("vote.title")}</h1>
  {#if votes.polls === null}
    <RowList as="div"><RetryRow onclick={() => votes.refresh()} /></RowList>
  {:else if votes.polls.length === 0}
    <Empty dashed>{t("vote.none")}</Empty>
  {/if}
  {#each open as poll (poll.id)}{@render card(poll, true)}{/each}
  {#if votes.mineFailed}
    <RowList as="div"><RetryRow onclick={() => votes.loadMine(sub, level)} /></RowList>
  {/if}
  {#if !level}
    <RowList as="div">
      {#if account.enabled && !account.profile}<AccountRow />{/if}
      <a href="/support" class={rowClass("lg", true)}>
        <Icon icon={heartIcon} class="shrink-0 text-hi" />
        <span class="min-w-0 flex-1 text-sm font-bold">{t("vote.support")}</span>
        <Icon icon={chevronRight} class="shrink-0 text-muted" />
      </a>
    </RowList>
  {/if}
  {#each closed as poll (poll.id)}{@render card(poll, false)}{/each}
</div>
