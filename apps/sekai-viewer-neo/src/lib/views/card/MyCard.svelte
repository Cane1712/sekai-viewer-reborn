<script lang="ts" module>
  import { viewHref } from "#lib/prefs/view-url.js";

  const bonuses: Record<string, Promise<CurrentEventBonus | null> | undefined> = {};
  const loadBonus = (region: string): Promise<CurrentEventBonus | null> => {
    const href = viewHref(`/api/now/${region}/event-bonus`);
    let request = bonuses[href];
    if (!request) {
      request = fetch(href).then((response) =>
        response.ok ? (response.json() as Promise<CurrentEventBonus | null>) : null
      );
      request.catch(() => {
        bonuses[href] = undefined;
      });
      bonuses[href] = request;
    }
    return request;
  };
</script>

<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  // The card layer's "Owned" section (DESIGN.md › Local data): an owned card's level, training,
  // master rank, skill level and side stories, saved at once, with the power they give and the
  // running event's bonus. Shown only for an owned card.
  import {
    cardBonusMatch,
    rarityBonusRate,
    type Card,
    type CardEpisode,
    type CardPower,
    type Region
  } from "@platform/sekai-domain";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import {
    assumedDetail,
    detailRange,
    detailStats,
    fitDetail,
    sideStories,
    type CardDetailInput,
    type CardDetailRange
  } from "#lib/local/card-detail.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import CardDetailEditor from "./CardDetailEditor.svelte";
  import type { CurrentEventBonus } from "#lib/server/loaders/current-bonus.js";

  type Stats = { performance: number; technique: number; stamina: number };

  let {
    card,
    region,
    powers,
    episodes,
    trainingBonus,
    masterRankBonuses,
    maxTotal
  }: {
    card: Card;
    region: Region;
    powers: readonly CardPower[];
    episodes: readonly CardEpisode[];
    trainingBonus: Stats | null;
    /** What each master rank adds, rank 1 first. */
    masterRankBonuses: readonly Stats[];
    /** The power at the top level, trained, with every side story read. */
    maxTotal: number | null;
  } = $props();
  const account = $derived(local.account(region));
  const text = useText();

  const stories = $derived(sideStories(episodes));
  const range = $derived<CardDetailRange>(
    detailRange({
      powerTop: powers.at(-1)?.level,
      maxLevel: card.maxLevel,
      trainable: trainingBonus !== null,
      skillMaxLevel: card.skill?.maxLevel,
      stories: stories.length
    })
  );
  const detail = $derived(fitDetail(account.cardDetail(card.id) ?? assumedDetail(range), range));
  const save = (change: Partial<CardDetailInput>): void =>
    account.setCardDetail(card.id, fitDetail({ ...detail, ...change }, range));

  const stats = $derived(detailStats(powers, stories, trainingBonus, masterRankBonuses, detail));
  // The bar's end: fully raised, master rank included.
  const fullTotal = $derived(
    maxTotal === null
      ? null
      : masterRankBonuses.reduce(
          (total, add) => total + add.performance + add.technique + add.stamina,
          maxTotal
        )
  );

  // The running event's bonus table, once per region and visit.
  let bonus = $state<CurrentEventBonus | null>(null);
  $effect(() => {
    let live = true;
    loadBonus(region).then(
      (value) => {
        if (live) bonus = value;
      },
      () => {}
    );
    return () => {
      live = false;
    };
  });
  const eventRate = $derived.by(() => {
    if (!bonus) return null;
    const match = cardBonusMatch(
      { characterId: card.characterId, attr: card.attr, supportUnit: card.supportUnit },
      bonus.deck
    );
    if (!match) return null;
    const own = bonus.cards.find((item) => item.cardId === card.id)?.bonusRate ?? 0;
    return {
      total: match.rate + rarityBonusRate(bonus.rarity, card.rarity, detail.masterRank) + own,
      name: bonus.event.name
    };
  });
</script>

<Section title={text().t("card.owned")}>
  {#snippet action()}
    <CardThumb
      {card}
      {region}
      trained={detail.trained}
      marks={{ level: detail.level, masterRank: detail.masterRank }}
      class="w-14 shrink-0"
    />
  {/snippet}
  <CardDetailEditor {range} {stories} {detail} onchange={save} />

  {#if stats || eventRate}
    <RowList as="dl" cols={stats && eventRate ? "grid-cols-2" : "grid-cols-1"}>
      {#if stats}
        <div class="flex flex-col gap-1.5 bg-surf px-3 py-2">
          <dt class="text-xs text-muted">{text().t("card.power")}</dt>
          <dd class="font-mono text-xl font-bold">{formatNumber(stats.total, text().locale)}</dd>
          {#if fullTotal}
            <dd class="relative h-1 bg-line" aria-hidden="true">
              <span
                class="absolute inset-y-0 left-0 bg-hi"
                style:width="{Math.min(100, (stats.total / fullTotal) * 100)}%"
              ></span>
            </dd>
            <dd class="font-mono text-xs text-muted">
              {text().f("card.ofMax", { value: formatNumber(fullTotal, text().locale) })}
            </dd>
          {/if}
        </div>
      {/if}
      {#if eventRate}
        <div class="flex flex-col gap-1.5 bg-surf px-3 py-2">
          <dt class="text-xs text-muted">{text().t("card.eventBonus")}</dt>
          <dd class="font-mono text-xl font-bold text-hi">+{eventRate.total}%</dd>
          <dd class="truncate text-xs text-muted">{eventRate.name}</dd>
        </div>
      {/if}
    </RowList>
  {/if}
</Section>
