<script lang="ts">
  // A gacha (spec III.4): what it is and until when, its pick-up cards, the real rates, how many
  // pulls a pick-up takes, what it costs, a simulated ten-pull and what it relates to.
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import CharacterList from "#lib/components/content/CharacterList.svelte";
  import { THUMB_GRID, THUMB_ROW_OF_5 } from "#lib/components/content/thumb-grid.js";
  import {
    chanceAtLeastOne,
    gachaGallery,
    gachaStatus,
    isPermanentEnd,
    pullTarget,
    rarityRank,
    simulatePulls,
    type PoolCard
  } from "@platform/sekai-domain";
  import Segmented from "#lib/components/Segmented.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Hero from "#lib/components/content/Hero.svelte";
  import OnAir from "#lib/components/content/OnAir.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import StatTile from "#lib/components/content/StatTile.svelte";
  import { rarityName } from "#lib/content-labels.js";
  import { assets } from "#lib/data/assets.js";
  import { formatDateTime, formatNumber, formatPercent, remaining } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import type { GachaData, GachaPoolCard } from "#lib/server/loaders/gachas.js";
  import LayerLink from "../LayerLink.svelte";
  import GallerySection from "../gallery/GallerySection.svelte";
  import { useNow } from "../live/now.svelte.js";
  import { useView, withParam } from "../view-context.js";
  import PullChart from "./PullChart.svelte";
  import { behaviorCost, behaviorName, kindName, rarityColor } from "./gacha-labels.js";

  let { data }: { data: GachaData } = $props();
  const text = useText();
  const view = useView();
  const now = useNow();

  const region = $derived(data.region);
  const account = $derived(local.account(region));
  const gacha = $derived(data.gacha);
  const pool = $derived(data.pool);
  const poolHref = $derived(`/gacha/${region}/${gacha.id}/pool`);
  const status = $derived(
    now.current === null ? null : gachaStatus(gacha.startAt, gacha.endAt, now.current)
  );
  const permanent = $derived(isPermanentEnd(gacha.endAt));

  let bannerFailed = $state(false);
  const banner = $derived(assets.gachaBanner(gacha.id, region));
  $effect(() => {
    void banner;
    bannerFailed = false;
  });

  // The gacha screen's background (2520x1440, the character near the middle). Its file is
  // usually `bg_gacha{id}_1.webp` and sometimes `bg_gacha{id}.webp`, so a failed load tries
  // the other name once before the hero goes without it.
  const backgrounds = $derived.by(() => {
    const first = assets.gachaBackground(gacha.assetBundleName, gacha.id, region);
    return first ? [first, first.replace(/_1\.webp$/, ".webp")] : [];
  });
  let backgroundTry = $state(0);
  $effect(() => {
    void backgrounds;
    backgroundTry = 0;
  });
  const background = $derived(backgrounds[backgroundTry] ?? null);

  $effect(() => {
    local.viewed({ kind: "gacha", href: `/gacha/${region}/${gacha.id}`, title: gacha.name });
  });

  const timeTag = $derived.by(() => {
    if (now.current === null || status === null) return null;
    if (status === "ended") return text().t("content.ended");
    if (status === "upcoming" && gacha.startAt !== null) {
      const left = remaining(gacha.startAt, now.current);
      return text().f("gacha.startsIn", { days: left.days, clock: left.clock });
    }
    if (permanent || gacha.endAt === null) return text().t("gacha.alwaysOpen");
    const left = remaining(gacha.endAt, now.current);
    return text().f("content.remaining", { days: left.days, clock: left.clock });
  });

  const period = $derived(
    now.current === null
      ? null
      : `${formatDateTime(gacha.startAt, text().locale)} → ${
          permanent ? text().t("gacha.alwaysOpen") : formatDateTime(gacha.endAt, text().locale)
        }`
  );

  // Pick-ups with a rate in this pool (all of them, unless a card's data is missing).
  const rated = $derived(
    data.pickups.filter((card): card is GachaPoolCard => card.chance !== null)
  );
  const oshiIds = $derived([
    ...new Set(
      data.pickups
        .map((card) => card.characterId)
        .filter((id): id is number => id !== null && local.isOshi(id))
    )
  ]);

  // How many pulls for a pick-up: the choice lives in the view's URL.
  const pullOptions = ["10", "50", "100", "200", "300"] as const;
  type Pulls = (typeof pullOptions)[number];
  const pullsParam = $derived(view.url().searchParams.get("pulls"));
  const pulls: Pulls = $derived(
    (pullOptions as readonly string[]).includes(pullsParam ?? "") ? (pullsParam as Pulls) : "100"
  );
  const target = $derived(
    view.url().searchParams.get("target") === "any" && rated.length > 1 ? "any" : "one"
  );
  const level = $derived(data.guarantee?.level ?? 0);
  const curve = (cards: readonly GachaPoolCard[]) => (count: number) =>
    chanceAtLeastOne(pullTarget(cards, level), count, data.guarantee);
  const oneCurve = $derived(curve(rated.slice(0, 1)));
  const anyCurve = $derived(curve(rated));
  const chance = $derived((target === "any" ? anyCurve : oneCurve)(Number(pulls)));
  const exchangeCost = $derived(data.exchange?.cost ?? null);

  // Rates per rarity, with what one card of it gets.
  const rateRows = $derived(
    pool.rarities.map((rarity) => {
      const cards = pool.cards.filter((card) => card.rarity === rarity.rarity);
      const ups = cards.filter((card) => card.pickup);
      const others = cards.filter((card) => !card.pickup);
      const upChance = ups[0]?.chance ?? null;
      const otherChance = others[0]?.chance ?? null;
      const sameWeight = cards.every((card) => card.weight === cards[0]?.weight);
      return {
        ...rarity,
        upChance,
        otherChance,
        sameWeight,
        boosted: ups.length > 0 && !sameWeight
      };
    })
  );
  const lowest = $derived(pool.rarities.at(-1)?.rarity ?? null);
  const boosted = $derived(rateRows.some((row) => row.boosted));

  // Costs: draw options of one group are alternatives (a ticket or crystals).
  const groupKey = (behavior: GachaData["behaviors"][number]): string =>
    behavior.groupId === null ? `b${behavior.id}` : `g${behavior.groupId}`;
  const costGroups = $derived(
    [...new Set(data.behaviors.map(groupKey))].map((key) =>
      data.behaviors
        .filter((behavior) => groupKey(behavior) === key)
        .sort((a, b) => (a.priority ?? 0) - (b.priority ?? 0))
    )
  );

  // The item a draw option spends, as the game shows it; none for a free or pass pull.
  const costIcon = (behavior: GachaData["behaviors"][number]): string | null => {
    switch (behavior.costType) {
      case "jewel":
      case "paid_jewel":
        return assets.commonMaterial("jewel", region);
      case "gacha_ticket":
        return assets.gachaTicket(behavior.costAssetBundleName, region);
      default:
        return null;
    }
  };

  const newMark = assets.gachaNewMark();

  // The simulated ten-pulls of this visit, for this gacha only.
  type Trial = {
    id: number;
    last: PoolCard<GachaPoolCard>[];
    total: number;
    top: number;
    up: number;
    runs: number;
  };
  let trial = $state<Trial | null>(null);
  const tally = $derived(trial?.id === gacha.id ? trial : null);
  const topRarity = $derived(pool.rarities[0]?.rarity ?? "rarity_4");
  const pullTen = (): void => {
    const cards = simulatePulls(pool, 10) as PoolCard<GachaPoolCard>[];
    const previous = tally ?? { id: gacha.id, last: [], total: 0, top: 0, up: 0, runs: 0 };
    trial = {
      id: gacha.id,
      last: cards,
      total: previous.total + cards.length,
      top: previous.top + cards.filter((card) => rarityRank(card.rarity) === 4).length,
      up: previous.up + cards.filter((card) => card.pickup).length,
      runs: previous.runs + 1
    };
  };

  const eventStatus = $derived(
    data.event && now.current !== null
      ? gachaStatus(data.event.startAt, data.event.endAt, now.current)
      : null
  );

  const gallery = $derived(gachaGallery(assets, gacha, region));

  const percent = (value: number): string => formatPercent(value, text().locale);
  const legendOf = (which: "one" | "any"): string =>
    which === "any"
      ? text().f("gacha.legend.any", { rate: percent(anyCurve(1)) })
      : text().f("gacha.legend.one", { rate: percent(oneCurve(1)) });
</script>

<svelte:head>
  {#if view.mode === "page"}<title>{text().f("page.title", { page: gacha.name })}</title>{/if}
</svelte:head>

<article class="flex flex-col gap-5 p-4 lg:p-5">
  <Hero class="-mx-4 -mt-4 border-x-0 border-t-0 lg:-mx-5 lg:-mt-5">
    {#if background}
      <img
        src={background}
        alt=""
        class="pointer-events-none absolute inset-y-0 right-0 size-full object-cover object-center opacity-40 sm:w-3/4 sm:opacity-100"
        onerror={() => (backgroundTry += 1)}
      />
      <span
        class="pointer-events-none absolute inset-y-0 left-0 hidden w-[55%] bg-linear-to-r from-surf from-45% to-transparent sm:block"
        aria-hidden="true"
      ></span>
    {/if}
    <div class="relative flex flex-col gap-2 p-4 pb-10 lg:p-5 lg:pb-10">
      {#if banner && !bannerFailed}
        <img
          src={banner}
          alt=""
          class="aspect-488/208 w-full max-w-md object-contain object-left"
          onerror={() => (bannerFailed = true)}
        />
      {/if}
      <div class="flex flex-wrap items-center gap-1.5">
        <span class="bg-brand px-1.5 py-0.5 text-xs font-bold text-brand-fg"
          >{kindName(text(), data.kind)}</span
        >
        {#if timeTag}
          <span
            class={[
              "border px-1.5 py-0.5 font-mono text-xs font-bold",
              status === "ongoing" && !permanent ? "border-now text-now" : "border-line2 text-muted"
            ]}>{timeTag}</span
          >
        {/if}
      </div>
      <p class="text-xs text-muted">
        {text().t(data.exchange ? "gacha.hero.exchangeable" : "gacha.hero.gacha")}
      </p>
      <h2 class="text-xl/tight font-black">{gacha.name}</h2>
      {#if period}<p class="font-mono text-xs text-muted">{period}</p>{/if}
    </div>
  </Hero>

  {#if data.pickups.length > 0}
    <Section title={text().t("gacha.pickups")}>
      {#if oshiIds.length > 0}
        <div class="flex items-center gap-2 text-xs text-muted">
          <span class="shrink-0">{text().t("gacha.oshiIn")}</span>
          <CharacterList
            ids={oshiIds}
            size={20}
            nameClass="text-xs font-bold text-fg"
            class="flex-1"
          />
        </div>
      {:else}
        <p class="text-xs text-muted">{text().t("gacha.noOshi")}</p>
      {/if}
      <ul class={[THUMB_GRID, "gap-2"]}>
        {#each data.pickups as card (card.id)}
          {@const oshi = card.characterId !== null && local.isOshi(card.characterId)}
          <li class="flex min-w-0 flex-col gap-1">
            <LayerLink
              href={`/card/${region}/${card.id}`}
              class="relative block"
              title={card.prefix}
            >
              <CardThumb {card} {region} alt={card.prefix} ring={oshi} />
              <span
                class="absolute top-0 right-0 bg-brand px-1 font-mono text-[10px] font-bold text-brand-fg"
                >UP</span
              >
            </LayerLink>
            {#if card.characterId}<CharacterTag
                id={card.characterId}
                size={16}
                class="text-xs font-bold"
              />{/if}
            {#if card.chance !== null}
              <span class="font-mono text-[11px] text-muted"
                >{text().f("gacha.perPull", { rate: percent(card.chance) })}</span
              >
            {/if}
          </li>
        {/each}
      </ul>
    </Section>
  {/if}

  {#if pool.rarities.length > 0}
    <Section title={text().t("gacha.rates")}>
      <ul class="flex flex-col gap-px border border-line bg-line">
        {#each rateRows as row (row.rarity)}
          <li class="flex flex-col gap-1 bg-surf px-3 py-2">
            <div class="flex items-center gap-3">
              <span class="w-16 shrink-0 text-sm font-bold">{rarityName(text(), row.rarity)}</span>
              <span class="h-2 min-w-0 flex-1 bg-line" aria-hidden="true">
                <span
                  class="block h-full"
                  style:width={`${Math.max(1, row.share * 100)}%`}
                  style:background={rarityColor(row.rarity)}
                ></span>
              </span>
              <span class="w-14 shrink-0 text-right font-mono text-sm font-bold"
                >{percent(row.share)}</span
              >
            </div>
            <p class="pl-19 font-mono text-[11px] text-muted">
              {#if row.boosted && row.upChance !== null}
                {text().f("gacha.rateSplit", {
                  up: percent(row.upChance),
                  other: row.otherChance === null ? "—" : percent(row.otherChance)
                })}
              {:else if row.sameWeight && (row.upChance ?? row.otherChance) !== null}
                {text().f("gacha.rateEach", {
                  count: row.count,
                  rate: percent(row.upChance ?? row.otherChance ?? 0)
                })}
              {:else}
                {text().f("gacha.cardCount", { count: row.count })}
              {/if}
            </p>
          </li>
        {/each}
        <li>
          <LayerLink
            href={poolHref}
            class="flex min-h-12 items-center gap-3 bg-surf px-3 py-2 font-bold hover:text-hi"
          >
            <span class="min-w-0 flex-1">{text().t("gacha.everyRate")}</span>
            <span class="font-mono text-xs text-muted"
              >{text().f("gacha.cardCount", { count: pool.cards.length })}</span
            >
            <span aria-hidden="true">›</span>
          </LayerLink>
        </li>
      </ul>
      <p class="text-xs text-muted">
        {#if lowest}{text().f("gacha.note.floor", { rarity: rarityName(text(), lowest) })}{/if}
        {#if level > 0}
          {text().f("gacha.note.guarantee", { rarity: rarityName(text(), `rarity_${level}`) })}
        {/if}
        {#if boosted}{text().t("gacha.note.boosted")}{/if}
      </p>
    </Section>
  {/if}

  {#if rated.length > 0}
    <Section title={text().t("gacha.howMany")}>
      {#if rated.length > 1}
        <Segmented
          label={text().t("gacha.targetLabel")}
          options={[
            { value: "one", label: text().t("gacha.target.one") },
            { value: "any", label: text().t("gacha.target.any") }
          ]}
          value={target}
          onchange={(value) =>
            view.setUrl(withParam(view.url(), "target", value === "any" ? "any" : null))}
        />
      {/if}
      <PullChart
        selected={target === "any" ? anyCurve : oneCurve}
        other={rated.length > 1 ? (target === "any" ? oneCurve : anyCurve) : null}
        pulls={Number(pulls)}
        exchangeAt={exchangeCost}
        label={text().f("gacha.chartLabel", { pulls, chance: percent(chance) })}
        legend={{
          selected: legendOf(target),
          other: rated.length > 1 ? legendOf(target === "any" ? "one" : "any") : null,
          exchange:
            exchangeCost === null ? null : text().f("gacha.exchange.line", { cost: exchangeCost })
        }}
      />
      <Segmented
        label={text().t("gacha.pulls")}
        mono
        options={pullOptions.map((value) => ({ value, label: value }))}
        value={pulls}
        onchange={(value) =>
          view.setUrl(withParam(view.url(), "pulls", value === "100" ? null : value))}
      />
      <div class="flex items-end gap-3 border border-line bg-surf p-3">
        <span class="font-display text-4xl leading-none font-black text-hi italic"
          >{percent(chance)}</span
        >
        <span class="pb-0.5 text-sm font-bold">
          {text().t(target === "any" ? "gacha.result.any" : "gacha.result.one")}
        </span>
      </div>
      <p class="text-xs text-muted">
        {#if data.crystalsPerPull !== null}
          {text().f("gacha.pullCost", {
            pulls: Number(pulls),
            crystals: formatNumber(Number(pulls) * data.crystalsPerPull, text().locale),
            tens: Number(pulls) / 10
          })}
        {/if}
        {#if data.exchange && exchangeCost !== null}
          {Number(pulls) >= exchangeCost
            ? text().f("gacha.exchange.reached", { cost: exchangeCost })
            : text().f("gacha.exchange.short", {
                cost: exchangeCost,
                short: exchangeCost - Number(pulls)
              })}
        {:else if data.exchange}
          {text().t("gacha.exchange.unknown")}
        {/if}
      </p>
    </Section>
  {/if}

  {#if costGroups.length > 0}
    <Section title={text().t("gacha.costs")}>
      <ul class="grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3">
        {#each costGroups as group (group[0].id)}
          <li class="flex flex-col gap-0.5 bg-surf px-3 py-2">
            <span class="text-xs text-muted">{behaviorName(text(), group[0])}</span>
            <span class="flex flex-wrap items-center gap-x-1 text-sm font-black">
              {#each group as behavior, index (behavior.id)}
                {#if index > 0}<span class="font-normal text-muted"
                    >{text().t("gacha.cost.or").trim()}</span
                  >{/if}
                <span class="inline-flex items-center gap-1">
                  {#if costIcon(behavior)}
                    <img src={costIcon(behavior)} alt="" class="size-5 shrink-0" loading="lazy" />
                  {/if}
                  {behaviorCost(text(), behavior)}
                </span>
              {/each}
            </span>
          </li>
        {/each}
      </ul>
    </Section>
  {/if}

  {#if pool.cards.length > 0}
    <Section title={text().t("gacha.trialTitle")}>
      {#snippet action()}
        <button
          type="button"
          class="chamfer press min-h-10 bg-brand px-4 text-sm font-bold text-brand-fg"
          use:hit
          onclick={pullTen}>{text().t(tally ? "gacha.trial.again" : "gacha.trial.pull")}</button
        >
      {/snippet}
      <ul class={[THUMB_ROW_OF_5, "gap-1.5"]} aria-live="polite">
        {#if tally}
          {#each tally.last as card, index (`${tally.runs}-${index}`)}
            {@const isNew =
              !account.isOwned(card.id) &&
              tally.last.findIndex((other) => other.id === card.id) === index}
            <li class="pop-in relative" style:animation-delay={`calc(${index} * var(--stagger))`}>
              <LayerLink href={`/card/${region}/${card.id}`} class="block" title={card.prefix}>
                <CardThumb
                  {card}
                  {region}
                  alt={card.prefix}
                  ring={card.characterId !== null && local.isOshi(card.characterId)}
                />
              </LayerLink>
              {#if isNew}
                <img
                  src={newMark}
                  alt={text().t("gacha.trial.new")}
                  class="pointer-events-none absolute -top-1 -left-1 w-3/5 -rotate-6"
                />
              {/if}
              {#if card.pickup}
                <span
                  class="absolute top-0 right-0 bg-brand px-1 font-mono text-[10px] font-bold text-brand-fg"
                  >UP</span
                >
              {/if}
            </li>
          {/each}
        {:else}
          {#each Array.from({ length: 10 }, (_, index) => index) as index (index)}
            <li
              class="flex aspect-square items-center justify-center border border-dashed border-line2 font-display text-xl text-muted"
              aria-hidden="true"
            >
              ?
            </li>
          {/each}
        {/if}
      </ul>
      <div
        class={[
          "grid gap-2",
          data.exchange && exchangeCost ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3"
        ]}
      >
        <StatTile label={text().t("gacha.trial.total")} value={String(tally?.total ?? 0)} />
        <StatTile
          label={text().f("gacha.trial.top", { rarity: rarityName(text(), topRarity) })}
          value={String(tally?.top ?? 0)}
        />
        <StatTile label={text().t("gacha.trial.up")} value={String(tally?.up ?? 0)} />
        {#if data.exchange && exchangeCost}
          <StatTile
            label={text().t("gacha.trial.seals")}
            value={`${Math.min(tally?.total ?? 0, exchangeCost)}/${exchangeCost}`}
          />
        {/if}
      </div>
      <p class="text-xs text-muted">
        {#if tally && data.exchange && exchangeCost && tally.total >= exchangeCost}
          {text().t("gacha.trial.canExchange")}
        {/if}
        {text().t("gacha.trial.note")}
      </p>
    </Section>
  {/if}

  <GallerySection title={gacha.name} images={gallery} />

  <Section title={text().t("gacha.related")}>
    <ul class="flex flex-col gap-px border border-line bg-line">
      {#if data.event}
        <li>
          <LayerLink
            href={`/event/${region}/${data.event.id}`}
            class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
          >
            <span class="w-24 shrink-0 text-xs text-muted">{text().t("gacha.samePeriod")}</span>
            <span class="min-w-0 flex-1 truncate font-bold">{data.event.name}</span>
            {#if eventStatus === "ongoing"}<OnAir label={text().t("content.onAir")} />{/if}
            <span aria-hidden="true">›</span>
          </LayerLink>
        </li>
      {/if}
      <li>
        <LayerLink
          href={poolHref}
          class="flex min-h-14 items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
        >
          <span class="min-w-0 flex-1 font-bold"
            >{text().f("gacha.allCards", { count: pool.cards.length })}</span
          >
          <span aria-hidden="true">›</span>
        </LayerLink>
      </li>
    </ul>
  </Section>
</article>
