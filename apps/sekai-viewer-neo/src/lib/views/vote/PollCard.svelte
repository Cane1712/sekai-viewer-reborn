<script lang="ts">
  // One poll (DESIGN.md › Vote): its options with their counts. Who has votes gives them out here,
  // then sends them together; with one vote an option is pressed, with more each has − and +.
  import minusIcon from "@iconify-icons/mdi/minus";
  import plusIcon from "@iconify-icons/mdi/plus";
  import Icon from "#lib/components/Icon.svelte";
  import Button from "#lib/components/content/Button.svelte";
  import Countdown from "#lib/components/content/Countdown.svelte";
  import RowList from "#lib/components/content/RowList.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { formatDate, formatNumber, formatPercent } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import {
    pollText,
    sameVotes,
    totalOf,
    withVotes,
    type MyVotes,
    type Poll,
    type Votes
  } from "#lib/polls/polls.js";
  import { displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import { RowSteps } from "#lib/views/account/row-steps.svelte.js";

  let {
    poll,
    open,
    now,
    mine,
    supporting,
    oncast,
    onstale
  }: {
    poll: Poll;
    open: boolean;
    now: number;
    /** The visitor's votes here, or null signed out. */
    mine: MyVotes | null;
    supporting: boolean;
    oncast: (votes: Votes) => Promise<void>;
    /** What the page shows of this poll is out of date. */
    onstale: () => void;
  } = $props();
  const text = useText();
  const t = (key: string): string => text().t(key);
  const say = (option: Poll["options"][number]): string => pollText(option.text, text().locale);

  const total = $derived(poll.options.reduce((sum, option) => sum + option.votes, 0));
  const closes = $derived(Date.parse(poll.closesAt));

  const cast = $derived(mine?.votes ?? {});
  /** The votes as given out here and not sent yet. */
  let draft = $state.raw<Votes | null>(null);
  // An option can be gone since.
  const shown = $derived.by((): Votes => {
    if (!draft) return cast;
    const ids = poll.options.map((option) => option.id);
    return Object.fromEntries(Object.entries(draft).filter(([id]) => ids.includes(id)));
  });
  const allowance = $derived(mine?.allowance ?? 0);
  const left = $derived(allowance - totalOf(shown));
  const voting = $derived(open && mine !== null && (allowance > 0 || totalOf(cast) > 0));
  /** One vote is given by pressing an option, more with − and +. */
  const picking = $derived(allowance === 1 && totalOf(cast) <= 1);
  /** The support behind these votes already votes here for another account. */
  const usedElsewhere = $derived(open && supporting && mine !== null && !voting);
  const tooMany = $derived(left < 0 && totalOf(shown) > 0);
  const changed = $derived(!sameVotes(shown, cast));

  let row = $state<HTMLElement>();
  const steps = new RowSteps<"none">("none", () => row);
  const { busy, problem } = $derived(steps);

  const give = (id: string, count: number): void => {
    steps.problem = null;
    draft = picking && count > 0 ? { [id]: 1 } : withVotes(shown, id, count);
  };
  const send = (): void => {
    const votes = shown;
    const ask = async (): Promise<void> => {
      try {
        await oncast(votes);
      } catch (error) {
        // Also without a code: the votes may have arrived all the same.
        onstale();
        throw error;
      }
    };
    const done = (): Promise<void> => {
      draft = null;
      return steps.show("none", "[data-mine]");
    };
    void steps.run(ask, done, { other: "support.ticket.problem.other" });
  };
</script>

{#snippet end()}
  <span class="shrink-0 font-mono text-xs text-muted">
    {#if open}
      <Countdown
        end={closes}
        {now}
        message={(days, clock) => text().f("content.remaining", { days, clock })}
      />
    {:else}
      {t("content.ended")} · {formatDate(closes, text().locale, displayTimeZone.current)}
    {/if}
  </span>
{/snippet}

<div bind:this={row}>
  <Section wrap level={2} title={pollText(poll.title, text().locale)} action={end}>
    <RowList>
      {#each poll.options as option (option.id)}
        {@const given = shown[option.id] ?? 0}
        {@const share = total > 0 ? option.votes / total : 0}
        <li class="relative flex min-h-14 items-center gap-3 overflow-hidden bg-surf px-3 py-2">
          <span
            class="absolute inset-0 origin-left bg-brand/20 transition-transform duration-(--dur-layer) ease-(--m-ease-out)"
            style:transform={`scaleX(${share})`}
            aria-hidden="true"
          ></span>
          <span class="relative flex min-w-0 flex-1 flex-col gap-0.5">
            <span class="text-sm font-bold wrap-break-word">{say(option)}</span>
            <span class="font-mono text-xs text-soft"
              >{text().f("vote.count", {
                count: option.votes,
                number: formatNumber(option.votes, text().locale)
              })} · {formatPercent(share, text().locale)}{#if given > 0 && !voting}
                · {text().f("vote.mineHere", { count: given })}{/if}</span
            >
          </span>
          {#if voting && picking}
            <Button
              size="lg"
              variant={given > 0 ? "primary" : "secondary"}
              class="relative"
              aria-pressed={given > 0}
              aria-label={`${t(given > 0 ? "vote.picked" : "vote.title")}: ${say(option)}`}
              disabled={busy}
              onclick={() => give(option.id, given > 0 ? 0 : 1)}
              >{t(given > 0 ? "vote.picked" : "vote.title")}</Button
            >
          {:else if voting}
            <span
              class="relative flex items-center gap-1"
              role="group"
              aria-label={text().f("vote.mineFor", { option: say(option) })}
            >
              <Button
                size="lg"
                class="w-11 px-0!"
                aria-label={t("vote.less")}
                disabled={busy}
                aria-disabled={given === 0}
                onclick={() => given > 0 && give(option.id, given - 1)}
                ><Icon icon={minusIcon} size={20} /></Button
              >
              <span class="w-7 text-center font-mono text-base font-bold tabular-nums">{given}</span
              >
              <Button
                size="lg"
                class="w-11 px-0!"
                aria-label={t("vote.more")}
                disabled={busy}
                aria-disabled={left <= 0}
                onclick={() => left > 0 && give(option.id, given + 1)}
                ><Icon icon={plusIcon} size={20} /></Button
              >
            </span>
          {/if}
        </li>
      {/each}
      {#if voting}
        <li class="flex min-h-14 flex-wrap items-center gap-3 bg-surf px-3 py-2">
          <span
            class="min-w-0 flex-1 text-sm font-bold outline-none"
            role="status"
            tabindex="-1"
            data-mine>{text().f("vote.mine", { used: totalOf(shown), all: allowance })}</span
          >
          <Button
            size="lg"
            variant="primary"
            {busy}
            disabled={busy || !changed || tooMany}
            onclick={send}>{t(totalOf(cast) > 0 ? "vote.change" : "vote.send")}</Button
          >
          {#if changed && (problem || tooMany)}
            <p class="w-full text-xs font-bold text-now" role="alert">
              {t(problem ?? "vote.problem.notEnough")}
            </p>
          {/if}
        </li>
      {:else if usedElsewhere}
        <li class="flex min-h-14 items-center bg-surf px-3 py-2 text-sm font-bold">
          {t("vote.usedElsewhere")}
        </li>
      {/if}
    </RowList>
  </Section>
</div>
