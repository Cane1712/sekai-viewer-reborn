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
  // The card layer's "Your copy" (DESIGN.md › Local data): an owned card's level, training,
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
  import Segmented from "#lib/components/Segmented.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { formatNumber } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import {
    assumedDetail,
    detailStats,
    fitDetail,
    levelCap,
    MAX_MASTER_RANK,
    TRAINING_LEVELS,
    type CardDetailInput,
    type CardDetailRange
  } from "#lib/local/card-detail.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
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

  const stories = $derived(
    ["first_part", "second_part"]
      .map((part) => episodes.find((episode) => episode.part === part))
      .filter((episode) => episode !== undefined)
  );
  const range = $derived<CardDetailRange>({
    // `maxLevel` is the cap before training; the power table runs to the cap after it.
    top:
      powers.at(-1)?.level ?? (card.maxLevel ?? 1) + (trainingBonus !== null ? TRAINING_LEVELS : 0),
    trainable: trainingBonus !== null,
    skillTop: card.skill?.maxLevel ?? 1,
    stories: stories.length
  });
  const detail = $derived(fitDetail(account.cardDetail(card.id) ?? assumedDetail(range), range));
  const cap = $derived(levelCap(range, detail.trained));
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

  const stepper =
    "press flex size-11 items-center justify-center bg-surf text-lg font-bold ring-1 ring-line2 ring-inset hover:text-hi disabled:opacity-40";
  const row = "flex min-h-13 flex-wrap items-center gap-x-3 gap-y-2 px-3 py-1.5";
</script>

<Section title={text().t("card.mine")}>
  {#snippet action()}
    <CardThumb
      {card}
      {region}
      trained={detail.trained}
      marks={{ level: detail.level, masterRank: detail.masterRank }}
      class="w-14 shrink-0"
    />
  {/snippet}
  <div class="flex flex-col divide-y divide-line border border-line bg-surf">
    <div class={row}>
      <span class="flex-1 text-sm font-bold">{text().t("card.level")}</span>
      <button
        type="button"
        class={stepper}
        aria-label={text().t("card.levelDown")}
        disabled={detail.level <= 1}
        use:hit
        onclick={() => save({ level: detail.level - 1 })}>−</button
      >
      <label class="flex items-baseline gap-0.5 font-mono">
        <span class="sr-only">{text().t("card.level")}</span>
        <input
          type="number"
          inputmode="numeric"
          min="1"
          max={cap}
          value={detail.level}
          class="w-12 bg-transparent text-center text-lg font-bold"
          onchange={(event) => save({ level: Number(event.currentTarget.value) || 1 })}
        />
        <span class="text-xs text-muted">/{cap}</span>
      </label>
      <button
        type="button"
        class={stepper}
        aria-label={text().t("card.levelUp")}
        disabled={detail.level >= cap}
        use:hit
        onclick={() => save({ level: detail.level + 1 })}>+</button
      >
      <Chip pressed={detail.level === cap} onclick={() => save({ level: cap })}>
        {text().t("card.levelMax")}
      </Chip>
    </div>
    {#if range.trainable}
      <div class={row}>
        <span class="flex-1 text-sm font-bold">{text().t("card.training")}</span>
        <div class="w-52 max-w-full">
          <Segmented
            label={text().t("card.training")}
            options={[
              { value: "untrained", label: text().t("card.untrained") },
              { value: "trained", label: text().t("card.trained") }
            ]}
            value={detail.trained ? "trained" : "untrained"}
            onchange={(value) =>
              save({
                trained: value === "trained",
                level: value === "trained" && detail.level === cap ? range.top : detail.level
              })}
          />
        </div>
      </div>
    {/if}
    <div class={row}>
      <span class="flex-1 text-sm font-bold">{text().t("card.masterRank")}</span>
      <div class="w-60 max-w-full">
        <Segmented
          label={text().t("card.masterRank")}
          mono
          options={Array.from({ length: MAX_MASTER_RANK + 1 }, (_, rank) => ({
            value: String(rank),
            label: String(rank)
          }))}
          value={String(detail.masterRank)}
          onchange={(value) => save({ masterRank: Number(value) })}
        />
      </div>
    </div>
    {#if card.skill && range.skillTop > 1}
      <div class={row}>
        <span class="flex-1 text-sm font-bold">{text().t("card.skillLevel")}</span>
        <div class="w-44 max-w-full">
          <Segmented
            label={text().t("card.skillLevel")}
            mono
            options={Array.from({ length: range.skillTop }, (_, index) => ({
              value: String(index + 1),
              label: String(index + 1)
            }))}
            value={String(detail.skillLevel)}
            onchange={(value) => save({ skillLevel: Number(value) })}
          />
        </div>
      </div>
    {/if}
    {#if stories.length > 0}
      <div class={row}>
        <span class="flex-1 text-sm font-bold">{text().t("card.watch")}</span>
        {#each stories as episode, index (episode.id)}
          {@const read = detail.sideStories > index}
          <Chip pressed={read} onclick={() => save({ sideStories: read ? index : index + 1 })}
            >{text().t(`card.story.${episode.part}`)}</Chip
          >
        {/each}
      </div>
    {/if}
  </div>

  {#if stats || eventRate}
    <dl class={["grid gap-px border border-line bg-line", stats && eventRate && "grid-cols-2"]}>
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
    </dl>
  {/if}
</Section>
