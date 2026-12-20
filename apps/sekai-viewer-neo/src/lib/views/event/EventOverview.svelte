<script lang="ts">
  // Event › Overview (spec III.2.a): the day and progress of a running event, the period, and rows
  // that lead to the other tabs and to the event's gacha, songs and virtual live. The type and the
  // time left are in the event's header, on every tab.
  import CharacterList from "#lib/components/content/CharacterList.svelte";
  import { eventProgress, readingKey, type EventPhase } from "@platform/sekai-domain";
  import Section from "#lib/components/content/Section.svelte";
  import { attrName } from "#lib/content-labels.js";
  import AttrIcon from "#lib/components/content/AttrIcon.svelte";
  import { formatDateTime, formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { EventDetailData } from "#lib/server/loaders/events.js";
  import LayerLink from "../LayerLink.svelte";
  import type { OwnedBonusCard } from "./event-data.js";

  type Tab = "overview" | "rank" | "bonus" | "pick" | "story";
  let {
    data,
    now,
    phase,
    owned,
    ownedLoading,
    setTab
  }: {
    data: EventDetailData;
    now: number;
    phase: EventPhase;
    owned: readonly OwnedBonusCard[];
    ownedLoading: boolean;
    setTab: (tab: Tab) => void;
  } = $props();
  const text = useText();

  const event = $derived(data.event);
  const region = $derived(data.region);
  const account = $derived(local.account(region));
  const end = $derived(event.aggregateAt ?? event.closedAt);
  const progress = $derived(
    event.startAt !== null && end !== null ? eventProgress(event.startAt, end, now) : null
  );
  const ownedCharacterCards = $derived(owned.filter((card) => card.match.kind !== "attr"));

  const readCount = $derived(
    data.story.episodes.filter(
      (episode) =>
        local.data.reading[readingKey({ kind: "event", id: event.id, no: episode.episodeNo })]?.read
    ).length
  );

  const rowClass =
    "flex min-h-14 w-full items-center gap-3 bg-surf px-3 py-2 text-left hover:text-hi";
</script>

{#if phase === "ongoing" && progress}
  <div class="flex flex-col gap-1.5">
    <p class="text-sm font-bold">
      {text().f("event.overview.day", { day: progress.day, days: progress.days })}
    </p>
    <div
      class="relative h-1.5 overflow-hidden bg-line"
      role="progressbar"
      aria-label={text().t("event.overview.progress")}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(progress.fraction * 100)}
    >
      <span class="absolute inset-y-0 left-0 bg-hi" style:width="{progress.fraction * 100}%"></span>
    </div>
  </div>
{/if}

<p class="font-mono text-xs text-muted">
  {formatDateTime(event.startAt, text().locale)} → {formatDateTime(end, text().locale)}
</p>

<ul class="flex flex-col gap-px border border-line bg-line">
  <li>
    <button type="button" class={rowClass} onclick={() => setTab("bonus")}>
      <span class="w-20 shrink-0 text-xs text-muted">{text().t("event.tab.bonus")}</span>
      <span class="flex min-w-0 flex-1 flex-col">
        {#if data.bonus.characters.length > 0}
          <CharacterList ids={data.bonus.characters} size={24} class="py-0.5" />
        {:else}
          <span class="font-bold">—</span>
        {/if}
        <span class="truncate text-xs text-muted">
          {#if data.bonus.attr}{@const [before, after] = text()
              .f("event.overview.bonusAttr", { attr: "\u0000" })
              .split("\u0000")}{before}<AttrIcon
              attr={data.bonus.attr}
              size={14}
              decorative
              class="align-[-3px]"
            />{attrName(text(), data.bonus.attr)}{after}{/if}
          {#if account.data.owned.length > 0 && !ownedLoading}
            · {text().f("event.overview.youOwn", { count: ownedCharacterCards.length })}
          {/if}
        </span>
      </span>
      <span aria-hidden="true">›</span>
    </button>
  </li>
  <li>
    <button type="button" class={rowClass} onclick={() => setTab("rank")}>
      <span class="w-20 shrink-0 text-xs text-muted">{text().t("event.tab.rank")}</span>
      <span class="flex min-w-0 flex-1 flex-col">
        {#await data.ranking}
          <span class="h-4 w-32 animate-pulse bg-line"></span>
        {:then ranking}
          {@const t100 =
            ranking.status === "available"
              ? ranking.tiers.find((tier) => tier.rank === 100)
              : undefined}
          {#if t100}
            <span class="truncate font-mono font-bold"
              >T100 {formatNumber(t100.score, text().locale)}</span
            >
            {#if t100.speed !== null && phase === "ongoing"}
              <span class="truncate font-mono text-xs text-muted"
                >{text().f("event.rank.speed", {
                  value: formatNumber(Math.round(t100.speed), text().locale)
                })}</span
              >
            {/if}
          {:else}
            <span class="truncate text-sm text-muted">{text().t("event.rank.unavailable")}</span>
          {/if}
        {/await}
      </span>
      <span aria-hidden="true">›</span>
    </button>
  </li>
  <li>
    <button type="button" class={rowClass} onclick={() => setTab("story")}>
      <span class="w-20 shrink-0 text-xs text-muted">{text().t("event.tab.story")}</span>
      <span class="flex min-w-0 flex-1 flex-col">
        <span class="truncate font-bold"
          >{text().f("event.story.count", { count: data.story.episodes.length })}</span
        >
        {#if readCount > 0}
          <span class="truncate text-xs text-muted"
            >{text().f("event.story.readCount", {
              read: readCount,
              total: data.story.episodes.length
            })}</span
          >
        {/if}
      </span>
      <span aria-hidden="true">›</span>
    </button>
  </li>
  {#if data.gacha}
    <li>
      <LayerLink href={`/gacha/${region}/${data.gacha.id}`} class={rowClass}>
        <span class="w-20 shrink-0 text-xs text-muted">{text().t("event.overview.gacha")}</span>
        <span class="min-w-0 flex-1 truncate font-bold">{data.gacha.name}</span>
        <span aria-hidden="true">›</span>
      </LayerLink>
    </li>
  {/if}
  {#each data.songs as song (song.id)}
    <li>
      <LayerLink href={`/music/${region}/${song.id}`} class={rowClass}>
        <span class="w-20 shrink-0 text-xs text-muted">{text().t("event.overview.song")}</span>
        <span class="flex min-w-0 flex-1 flex-col">
          <span class="truncate font-bold">{song.title}</span>
          <span class="truncate text-xs text-muted">{text().t("event.overview.newSong")}</span>
        </span>
        <span aria-hidden="true">›</span>
      </LayerLink>
    </li>
  {/each}
  {#if data.virtualLive}
    <li>
      <LayerLink href={`/live/${region}/${data.virtualLive.id}`} class={rowClass}>
        <span class="w-20 shrink-0 text-xs text-muted">{text().t("event.overview.live")}</span>
        <span class="min-w-0 flex-1 truncate font-bold">{data.virtualLive.name}</span>
        <span aria-hidden="true">›</span>
      </LayerLink>
    </li>
  {/if}
  {#if data.rewardTiers}
    <li class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2">
      <span class="w-20 shrink-0 text-xs text-muted">{text().t("event.overview.rewards")}</span>
      <span class="min-w-0 flex-1 truncate text-sm"
        >{text().f("event.overview.rewardTiers", { count: data.rewardTiers })}</span
      >
    </li>
  {/if}
</ul>

{#if data.story.outline}
  <Section title={text().t("event.overview.outline")}>
    <p class="text-sm whitespace-pre-line text-soft">{data.story.outline}</p>
  </Section>
{/if}
