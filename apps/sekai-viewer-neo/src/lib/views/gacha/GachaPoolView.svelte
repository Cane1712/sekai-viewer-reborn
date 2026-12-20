<script lang="ts">
  // Every card of a gacha with its chance per pull (spec III.5): the rarity split, filters for
  // the visitor's oshi and the cards they miss, and Have/Missing toggles that write to Me › Owned.
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import { chanceAtLeastOne, pullTarget, rarityRank, type PoolCard } from "@platform/sekai-domain";
  import { CARD_PAGE_SIZE } from "#lib/card-paging.js";
  import Segmented from "#lib/components/Segmented.svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import CharAvatar from "#lib/components/content/CharAvatar.svelte";
  import Chip from "#lib/components/content/Chip.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import StatTile from "#lib/components/content/StatTile.svelte";
  import { attrName, characterName, rarityName } from "#lib/content-labels.js";
  import AttrIcon from "#lib/components/content/AttrIcon.svelte";
  import { formatNumber, formatPercent } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { GachaData, GachaPoolCard } from "#lib/server/loaders/gachas.js";
  import LayerLink from "../LayerLink.svelte";
  import { useView, withParam } from "../view-context.js";
  import { rarityColor } from "./gacha-labels.js";

  let { data }: { data: GachaData } = $props();
  const text = useText();
  const view = useView();

  type Card = PoolCard<GachaPoolCard>;
  const region = $derived(data.region);
  const account = $derived(local.account(region));
  const pool = $derived(data.pool);
  const cards = $derived(pool.cards as readonly Card[]);
  const level = $derived(data.guarantee?.level ?? 0);
  const percent = (value: number): string => formatPercent(value, text().locale);

  // Filters live in the view's URL.
  const params = $derived(view.url().searchParams);
  const rarityParam = $derived(params.get("rarity"));
  const rarity = $derived(
    pool.rarities.some((item) => item.rarity === rarityParam) ? (rarityParam ?? "all") : "all"
  );
  const oshiOnly = $derived(params.get("oshi") === "1");
  const missingOnly = $derived(params.get("missing") === "1");
  const setParam = (name: string, value: string | null): void =>
    view.setUrl(withParam(view.url(), name, value));

  const isOshiCard = (card: Card): boolean =>
    card.characterId !== null && local.isOshi(card.characterId);
  const visible = $derived(
    cards.filter(
      (card) =>
        (rarity === "all" || card.rarity === rarity) &&
        (!oshiOnly || isOshiCard(card)) &&
        (!missingOnly || !account.isOwned(card.id))
    )
  );

  // Pick-ups are their own group when their rate stands out within their rarity.
  const boostedRarities = $derived(
    new Set(
      pool.rarities
        .filter((item) => {
          const ofRarity = cards.filter((card) => card.rarity === item.rarity);
          return (
            ofRarity.some((card) => card.pickup) &&
            !ofRarity.every((card) => card.weight === ofRarity[0]?.weight)
          );
        })
        .map((item) => item.rarity)
    )
  );
  const isUpCard = (card: Card): boolean => card.pickup && boostedRarities.has(card.rarity);

  type Group = { key: string; title: string; all: readonly Card[]; shown: readonly Card[] };
  const order = (list: readonly Card[]): Card[] =>
    [...list].sort(
      (a, b) => Number(isOshiCard(b)) - Number(isOshiCard(a)) || b.chance - a.chance || b.id - a.id
    );
  const groups = $derived.by((): Group[] => {
    const result: Group[] = [];
    const ups = cards.filter(isUpCard);
    if (ups.length > 0) {
      result.push({
        key: "up",
        title: text().t("gacha.pool.upGroup"),
        all: ups,
        shown: order(visible.filter(isUpCard))
      });
    }
    for (const item of pool.rarities) {
      const all = cards.filter((card) => card.rarity === item.rarity && !isUpCard(card));
      if (all.length === 0) continue;
      result.push({
        key: item.rarity,
        title: ups.some((card) => card.rarity === item.rarity)
          ? text().f("gacha.pool.otherGroup", { rarity: rarityName(text(), item.rarity) })
          : rarityName(text(), item.rarity),
        all,
        shown: order(visible.filter((card) => card.rarity === item.rarity && !isUpCard(card)))
      });
    }
    return result.filter(
      (group) => rarity === "all" || group.shown.length > 0 || group.all[0]?.rarity === rarity
    );
  });

  // Rows per group: 6 at first, 40 more per tap; pick-ups always in full.
  const FIRST = 6;
  const STEP = CARD_PAGE_SIZE;
  let limits = $state<Record<string, number>>({});
  const limitOf = (group: Group): number =>
    group.key === "up" ? group.shown.length : (limits[group.key] ?? FIRST);

  // The stacked bar: low rarities first, pick-ups last.
  const segments = $derived(
    [...pool.rarities].reverse().flatMap((item) => {
      const ofRarity = cards.filter((card) => card.rarity === item.rarity);
      if (!boostedRarities.has(item.rarity)) {
        return [
          {
            key: item.rarity,
            rarity: item.rarity,
            up: false,
            count: ofRarity.length,
            share: item.share
          }
        ];
      }
      const ups = ofRarity.filter((card) => card.pickup);
      const sum = (list: readonly Card[]) => list.reduce((total, card) => total + card.chance, 0);
      const others = ofRarity.filter((card) => !card.pickup);
      return [
        {
          key: `${item.rarity}-other`,
          rarity: item.rarity,
          up: false,
          count: others.length,
          share: sum(others)
        },
        {
          key: `${item.rarity}-up`,
          rarity: item.rarity,
          up: true,
          count: ups.length,
          share: sum(ups)
        }
      ];
    })
  );
  const segmentLabel = (segment: (typeof segments)[number]): string =>
    boostedRarities.has(segment.rarity)
      ? text().f(segment.up ? "gacha.pool.segmentUp" : "gacha.pool.segmentOther", {
          rarity: rarityName(text(), segment.rarity)
        })
      : rarityName(text(), segment.rarity);

  // The zoom on the boosted rarity: one pick-up against one other card.
  const zoom = $derived.by(() => {
    const target = pool.rarities.find((item) => boostedRarities.has(item.rarity));
    if (!target) return null;
    const ofRarity = cards.filter((card) => card.rarity === target.rarity);
    const up = ofRarity.find((card) => card.pickup);
    const other = ofRarity.find((card) => !card.pickup);
    if (!up || !other) return null;
    return {
      rarity: target.rarity,
      share: target.share,
      up,
      other,
      ratio: Math.round(up.chance / other.chance)
    };
  });

  // Oshi summary: each oshi's cards here and the chance a pull is one of their top cards.
  const oshiRows = $derived(
    local.data.oshi
      .map((id) => {
        const own = cards.filter((card) => card.characterId === id);
        const top = own.filter((card) => rarityRank(card.rarity) === 4);
        return {
          id,
          top: top.length,
          up: top.filter((card) => card.pickup).length,
          total: own.length,
          chance: top.reduce((sum, card) => sum + card.chance, 0)
        };
      })
      .filter((row) => row.total > 0)
  );

  // The top-rarity cards the visitor does not have.
  const missingTop = $derived(
    cards.filter((card) => rarityRank(card.rarity) === 4 && !account.isOwned(card.id))
  );
  const missingChance = (pulls: number): number =>
    chanceAtLeastOne(pullTarget(missingTop, level), pulls, data.guarantee);
  const missingPerPull = $derived(missingTop.reduce((sum, card) => sum + card.chance, 0));

  const rarityOptions = $derived([
    { value: "all", label: text().t("gacha.pool.all") },
    ...pool.rarities.map((item) => ({ value: item.rarity, label: rarityName(text(), item.rarity) }))
  ]);
  const groupTotal = (list: readonly Card[]): number =>
    list.reduce((sum, card) => sum + card.chance, 0);
</script>

<svelte:head>
  {#if view.mode === "page"}<title
      >{text().f("page.title", {
        page: `${data.gacha.name} · ${text().t("layer.gachaPool")}`
      })}</title
    >{/if}
</svelte:head>

{#snippet owned(card: Card)}
  {@const have = account.isOwned(card.id)}
  <button
    type="button"
    class={[
      "chamfer press min-h-9 w-20 shrink-0 px-2 text-xs font-bold",
      have
        ? "bg-brand text-brand-fg"
        : "bg-surf text-muted ring-1 ring-line2 ring-inset hover:text-hi"
    ]}
    aria-pressed={have}
    aria-label={text().f("gacha.pool.ownedLabel", { card: card.prefix })}
    onclick={() => account.toggleOwned(card.id)}>{text().t("gacha.pool.col.owned")}</button
  >
{/snippet}

<article class="@container flex flex-col gap-5 p-4 lg:p-5">
  <header class="flex flex-col gap-1">
    <LayerLink
      href={`/gacha/${region}/${data.gacha.id}`}
      class="self-start text-sm font-bold text-hi hover:underline">‹ {data.gacha.name}</LayerLink
    >
    <h2 class="text-lg/tight font-black">
      {text().f("gacha.pool.summary", { count: cards.length })}
    </h2>
  </header>

  <div class="flex flex-col gap-2">
    <div
      class="flex h-6 w-full gap-px border border-line bg-line"
      role="img"
      aria-label={segments
        .map((segment) => `${segmentLabel(segment)} ${percent(segment.share)}`)
        .join(", ")}
    >
      {#each segments as segment (segment.key)}
        <span
          class={["h-full", segment.up && "outline-2 -outline-offset-2 outline-hi"]}
          style:flex-grow={segment.share}
          style:min-width="4px"
          style:background={rarityColor(segment.rarity)}
        ></span>
      {/each}
    </div>
    <ul class="grid grid-cols-1 gap-x-4 gap-y-1 text-xs sm:grid-cols-2">
      {#each [...segments].reverse() as segment (segment.key)}
        <li class="flex items-center gap-1.5">
          <span class="size-2.5 shrink-0" style:background={rarityColor(segment.rarity)}></span>
          <span class="min-w-0 flex-1 truncate"
            >{segmentLabel(segment)} · {text().f("gacha.cardCount", { count: segment.count })}</span
          >
          <span class={["font-mono font-bold", segment.up && "text-hi"]}
            >{percent(segment.share)}</span
          >
        </li>
      {/each}
    </ul>
    {#if zoom}
      <div class="flex flex-col gap-1 border border-line bg-surf px-3 py-2 text-xs">
        <p class="font-bold">
          {text().f("gacha.pool.zoom", {
            rarity: rarityName(text(), zoom.rarity),
            share: percent(zoom.share)
          })}
        </p>
        <p class="text-muted">
          {text().f("gacha.pool.zoomNote", {
            up: percent(zoom.up.chance),
            other: percent(zoom.other.chance),
            ratio: formatNumber(zoom.ratio, text().locale)
          })}
        </p>
      </div>
    {/if}
  </div>

  <div class="flex flex-col gap-2">
    <Segmented
      label={text().t("gacha.pool.rarity")}
      options={rarityOptions}
      value={rarity}
      onchange={(value) => setParam("rarity", value === "all" ? null : value)}
    />
    <div class="flex flex-wrap items-center gap-2">
      <Chip pressed={oshiOnly} onclick={() => setParam("oshi", oshiOnly ? null : "1")}
        >{text().t("gacha.pool.oshiOnly")}</Chip
      >
      <Chip pressed={missingOnly} onclick={() => setParam("missing", missingOnly ? null : "1")}
        >{text().t("gacha.pool.missingOnly")}</Chip
      >
      <span class="ml-auto font-mono text-xs text-muted" aria-live="polite"
        >{text().f("gacha.pool.showing", { shown: visible.length, total: cards.length })}</span
      >
    </div>
  </div>

  {#if oshiOnly}
    <Section title={text().t("gacha.pool.oshiTitle")}>
      {#if local.data.oshi.length === 0}
        <p class="text-sm text-muted">{text().t("gacha.pool.noOshi")}</p>
      {:else if oshiRows.length === 0}
        <p class="text-sm text-muted">{text().t("gacha.pool.oshiNone")}</p>
      {:else}
        <ul class="flex flex-col gap-px border border-line bg-line">
          {#each oshiRows as row (row.id)}
            <li class="flex items-center gap-3 bg-surf px-3 py-2">
              <CharAvatar id={row.id} size={32} />
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="truncate text-sm font-bold">{characterName(text(), row.id)}</span>
                <span class="text-xs text-muted"
                  >{text().f("gacha.pool.oshiCards", {
                    top: row.top,
                    up: row.up,
                    total: row.total
                  })}</span
                >
              </span>
              <span class="font-mono text-sm font-bold">{percent(row.chance)}</span>
            </li>
          {/each}
        </ul>
        <p class="text-xs text-muted">{text().t("gacha.pool.oshiNote")}</p>
      {/if}
    </Section>
  {/if}

  {#if missingOnly}
    <Section title={text().t("gacha.pool.missingTitle")}>
      {#if missingTop.length === 0}
        <p class="text-sm text-muted">{text().t("gacha.pool.missingNone")}</p>
      {:else}
        <div class="flex items-end gap-3 border border-line bg-surf p-3">
          <span class="font-display text-4xl leading-none font-black text-hi italic"
            >{percent(missingChance(10))}</span
          >
          <span class="pb-0.5 text-sm font-bold">{text().t("gacha.pool.missingTen")}</span>
        </div>
        <div class="grid grid-cols-3 gap-2">
          {#each [10, 50, 100] as count (count)}
            <StatTile
              label={text().f("gacha.pool.inPulls", { count })}
              value={percent(missingChance(count))}
            />
          {/each}
        </div>
        <p class="text-xs text-muted">
          {text().f("gacha.pool.missingNote", {
            count: missingTop.length,
            rate: percent(missingPerPull)
          })}
        </p>
      {/if}
    </Section>
  {/if}

  {#each groups as group (group.key)}
    {@const limit = limitOf(group)}
    {@const rows = group.shown.slice(0, limit)}
    {@const sameChance = group.all.every((card) => card.chance === group.all[0]?.chance)}
    <section class="flex flex-col gap-2" aria-label={group.title}>
      <div class="flex flex-col gap-0.5">
        <div class="flex min-h-8 items-center gap-2">
          <h3 class="tick-heading min-w-0 flex-1 truncate text-[15px] font-black">{group.title}</h3>
          <span class="shrink-0 font-mono text-xs font-bold"
            >{text().f("gacha.pool.groupTotal", { rate: percent(groupTotal(group.shown)) })}</span
          >
        </div>
        <p class="font-mono text-xs text-muted">
          {sameChance && group.all[0]
            ? text().f("gacha.pool.groupEach", {
                count: group.shown.length,
                rate: percent(group.all[0].chance)
              })
            : text().f("gacha.pool.groupCount", {
                shown: group.shown.length,
                total: group.all.length
              })}
        </p>
      </div>
      {#if group.shown.length === 0}
        <p class="border border-line bg-surf p-3 text-sm text-muted">
          {text().t("gacha.pool.groupEmpty")}
        </p>
      {:else}
        <!-- Phones and narrow panels: rows. -->
        <ul class="flex flex-col gap-px border border-line bg-line @2xl:hidden">
          {#each rows as card (card.id)}
            {@const oshi = isOshiCard(card)}
            <li class="flex items-center gap-3 bg-surf px-3 py-2">
              <LayerLink
                href={`/card/${region}/${card.id}`}
                class="flex min-w-0 flex-1 items-center gap-3 hover:text-hi"
              >
                <CardThumb {card} {region} alt="" ring={oshi} class="w-12 shrink-0" />
                <span class="flex min-w-0 flex-1 flex-col">
                  <span class="truncate text-sm font-bold">{card.prefix}</span>
                  <span class="flex min-w-0 items-center gap-1 text-xs text-muted"
                    >{#if card.characterId}<CharacterTag
                        id={card.characterId}
                        size={16}
                      />{/if}<AttrIcon attr={card.attr} size={16} />{#if oshi}<span class="shrink-0"
                        >· {text().t("gacha.pool.oshiTag")}</span
                      >{/if}</span
                  >
                </span>
                <span class={["shrink-0 font-mono text-sm font-bold", card.pickup && "text-hi"]}
                  >{percent(card.chance)}</span
                >
              </LayerLink>
              {@render owned(card)}
            </li>
          {/each}
        </ul>
        <!-- Wide: a table with the weights. -->
        <table class="hidden w-full border border-line text-sm @2xl:table">
          <thead class="bg-bg text-left text-xs text-muted">
            <tr>
              <th scope="col" class="w-14 px-2 py-1.5"
                ><span class="sr-only">{text().t("gacha.pool.col.art")}</span></th
              >
              <th scope="col" class="px-2 py-1.5">{text().t("gacha.pool.col.card")}</th>
              <th scope="col" class="px-2 py-1.5">{text().t("gacha.pool.col.character")}</th>
              <th scope="col" class="px-2 py-1.5">{text().t("gacha.pool.col.attr")}</th>
              <th scope="col" class="px-2 py-1.5 text-right">{text().t("gacha.pool.col.rate")}</th>
              <th scope="col" class="px-2 py-1.5 text-right">{text().t("gacha.pool.col.weight")}</th
              >
              <th scope="col" class="px-2 py-1.5">{text().t("gacha.pool.col.owned")}</th>
            </tr>
          </thead>
          <tbody>
            {#each rows as card (card.id)}
              {@const oshi = isOshiCard(card)}
              <tr class="border-t border-line bg-surf">
                <td class="px-2 py-1.5">
                  <LayerLink
                    href={`/card/${region}/${card.id}`}
                    class="block w-10"
                    title={card.prefix}
                  >
                    <CardThumb {card} {region} alt={card.prefix} ring={oshi} />
                  </LayerLink>
                </td>
                <td class="max-w-0 px-2 py-1.5">
                  <LayerLink
                    href={`/card/${region}/${card.id}`}
                    class="block truncate font-bold hover:text-hi">{card.prefix}</LayerLink
                  >
                </td>
                <td class="px-2 py-1.5 whitespace-nowrap">
                  {#if card.characterId}<CharacterTag
                      id={card.characterId}
                      size={18}
                      whole
                      class="align-middle"
                    />{/if}
                  {#if oshi}<span class="ml-1 bg-brand px-1 text-[10px] font-bold text-brand-fg"
                      >{text().t("gacha.pool.oshiTag")}</span
                    >{/if}
                </td>
                <td class="px-2 py-1.5 whitespace-nowrap"
                  ><span class="inline-flex items-center gap-1"
                    ><AttrIcon attr={card.attr} size={16} decorative /><span class="max-sm:sr-only"
                      >{attrName(text(), card.attr)}</span
                    ></span
                  ></td
                >
                <td class={["px-2 py-1.5 text-right font-mono font-bold", card.pickup && "text-hi"]}
                  >{percent(card.chance)}</td
                >
                <td class="px-2 py-1.5 text-right font-mono text-xs text-muted"
                  >{formatNumber(card.weight, text().locale)}</td
                >
                <td class="px-2 py-1.5">{@render owned(card)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
        {#if group.shown.length > limit}
          <button
            type="button"
            class="chamfer press min-h-10 self-start bg-surf px-4 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
            onclick={() => (limits[group.key] = limit + STEP)}
            >{text().f("gacha.pool.showMore", {
              count: Math.min(STEP, group.shown.length - limit),
              rest: group.shown.length - limit
            })}</button
          >
        {/if}
      {/if}
    </section>
  {/each}

  <Section title={text().t("gacha.pool.howTitle")}>
    <p class="text-xs text-muted">{text().t("gacha.pool.formula")}</p>
    {#if zoom}
      <p class="font-mono text-xs text-muted">
        {text().f("gacha.pool.example", {
          share: percent(zoom.share),
          weight: formatNumber(zoom.up.weight, text().locale),
          total: formatNumber(
            pool.rarities.find((item) => item.rarity === zoom.rarity)?.weight ?? 0,
            text().locale
          ),
          rate: percent(zoom.up.chance)
        })}
      </p>
    {/if}
    {#if pool.unknown > 0}
      <p class="text-xs text-muted">{text().f("gacha.pool.unknown", { count: pool.unknown })}</p>
    {/if}
  </Section>
</article>
