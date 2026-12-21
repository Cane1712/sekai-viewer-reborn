<script lang="ts">
  import RowList from "#lib/components/content/RowList.svelte";
  import Empty from "#lib/components/content/Empty.svelte";
  // Me › Want: the visitor's crystals, then each running gacha that holds wanted cards with the
  // chance of pulling them with those crystals, then the wanted cards no gacha holds now.
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import { chanceAtLeastOne, pullTarget, type Region } from "@platform/sekai-domain";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Countdown from "#lib/components/content/Countdown.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { formatPercent } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { MAX_CRYSTALS } from "#lib/local/local-data.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { hit } from "#lib/motion/hit.js";
  import LayerLink from "../LayerLink.svelte";
  import type { WantedGacha } from "#lib/server/loaders/wanted.js";
  import { loadWanted } from "./me-api.svelte.js";
  import { thumbRegion, type MeCard } from "./me-data.js";

  let {
    region,
    byId,
    loading
  }: { region: Region; byId: ReadonlyMap<number, MeCard>; loading: boolean } = $props();
  const account = $derived(local.account(region));
  const text = useText();

  /** The crystals of a ten-pull, the step of the − and + buttons. */
  const STEP = 3000;
  /** Crystals a pull costs when the gacha does not say. */
  const PULL = 300;

  let gachas = $state<{ key: string; list: WantedGacha[] } | null>(null);
  let failed = $state(false);
  const key = $derived(`${region}:${account.data.wanted.join(",")}`);
  $effect(() => {
    const current = key;
    const ids = [...account.data.wanted];
    let live = true;
    failed = false;
    loadWanted(region, ids).then(
      (list) => {
        if (live) gachas = { key: current, list };
      },
      () => {
        if (live) failed = true;
      }
    );
    return () => {
      live = false;
    };
  });
  const running = $derived(gachas?.key === key ? gachas.list : null);

  const crystals = $derived(account.data.crystals ?? 0);
  const now = Date.now();
  const inPool = $derived(new Set(running?.flatMap((gacha) => gacha.cards.map((card) => card.id))));
  const waiting = $derived(
    account.data.wanted
      .filter((id) => !inPool.has(id))
      .map((id) => byId.get(id))
      .filter((card): card is MeCard => card !== undefined)
  );
  const pullsOf = (gacha: WantedGacha): number =>
    Math.floor(crystals / (gacha.crystalsPerPull ?? PULL));
  const chance = (gacha: WantedGacha, cards: WantedGacha["cards"]): number =>
    chanceAtLeastOne(
      pullTarget(cards, gacha.guarantee?.level ?? 0),
      pullsOf(gacha),
      gacha.guarantee
    );
  const setCrystals = (value: number): void => account.setCrystals(value);
  const stepper =
    "press flex size-11 shrink-0 items-center justify-center bg-surf text-lg font-bold ring-1 ring-line2 ring-inset hover:text-hi disabled:opacity-40";
</script>

{#if account.data.wanted.length === 0}
  <Empty dashed>
    {text().t("me.wishlist.empty")}
  </Empty>
{:else}
  <div class="flex flex-col gap-5">
    <div class="flex items-center gap-2 border border-line bg-surf px-3 py-2">
      <label for="me-crystals" class="flex-1 text-sm font-bold"
        >{text().t("me.wishlist.crystals")}</label
      >
      <button
        type="button"
        class={stepper}
        aria-label={text().f("me.wishlist.less", { count: STEP })}
        disabled={crystals <= 0}
        use:hit
        onclick={() => setCrystals(crystals - STEP)}>−</button
      >
      <input
        id="me-crystals"
        type="number"
        inputmode="numeric"
        min="0"
        max={MAX_CRYSTALS}
        step={PULL}
        value={account.data.crystals ?? ""}
        placeholder="0"
        class="h-11 w-24 border-b border-line2 bg-transparent text-center font-mono text-lg font-bold"
        onchange={(event) => {
          const value = event.currentTarget.valueAsNumber;
          account.setCrystals(Number.isNaN(value) ? null : value);
        }}
      />
      <button
        type="button"
        class={stepper}
        aria-label={text().f("me.wishlist.more", { count: STEP })}
        disabled={crystals >= MAX_CRYSTALS}
        use:hit
        onclick={() => setCrystals(crystals + STEP)}>+</button
      >
      <span class="w-16 shrink-0 text-right font-mono text-xs text-muted">
        {text().f("me.wishlist.pulls", { count: Math.floor(crystals / PULL) })}
      </span>
    </div>

    {#if failed}
      <p class="py-4 text-center text-sm text-muted">{text().t("layer.failed")}</p>
    {:else if running === null}
      <div class="h-40 animate-pulse bg-surf" aria-hidden="true"></div>
    {:else}
      {#each running as gacha (gacha.id)}
        {@const pulls = pullsOf(gacha)}
        <section class="flex flex-col border border-line bg-surf" aria-label={gacha.name}>
          <div class="flex flex-col gap-1 border-b border-line px-3 py-2.5">
            <p class="flex items-center gap-2 text-xs font-bold text-now">
              <span class="size-1.5 bg-now" aria-hidden="true"></span>
              {#if gacha.endAt !== null}
                <Countdown
                  end={gacha.endAt}
                  {now}
                  message={(days, clock) => text().f("me.wishlist.endsIn", { days, clock })}
                />
              {/if}
            </p>
            <LayerLink
              href={`/gacha/${region}/${gacha.id}`}
              class="flex items-baseline gap-2 font-black hover:text-hi"
            >
              <span class="min-w-0 flex-1 truncate">{gacha.name}</span>
              <span class="shrink-0 text-xs font-bold text-muted" aria-hidden="true">›</span>
            </LayerLink>
            {#if gacha.cards.length > 1}
              <p class="flex items-baseline gap-2">
                <span class="font-display text-3xl font-black text-hi"
                  >{formatPercent(chance(gacha, gacha.cards), text().locale)}</span
                >
                <span class="text-xs text-muted">{text().t("me.wishlist.anyOf")}</span>
              </p>
            {/if}
          </div>
          <ul class="flex flex-col divide-y divide-line">
            {#each gacha.cards as wanted (wanted.id)}
              {@const card = byId.get(wanted.id)}
              <li class="flex items-center gap-3 px-3 py-2">
                {#if card}
                  <LayerLink href={`/card/${region}/${card.id}`} class="block w-12 shrink-0">
                    <CardThumb {card} region={thumbRegion} alt={card.prefix} />
                  </LayerLink>
                {/if}
                <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span class="truncate text-sm font-bold">{card?.prefix ?? `#${wanted.id}`}</span>
                  <span class="font-mono text-xs text-muted">
                    {text().f("me.wishlist.perPull", {
                      rate: formatPercent(wanted.chance, text().locale),
                      count: pulls
                    })}
                  </span>
                </span>
                <span class="shrink-0 font-display text-xl font-black"
                  >{formatPercent(chance(gacha, [wanted]), text().locale)}</span
                >
              </li>
            {/each}
          </ul>
          {#if gacha.exchangeCost !== null && gacha.cards.some((card) => card.pickup)}
            <p class="flex items-center gap-3 border-t border-line px-3 py-2 text-sm">
              <span class="flex-1 font-bold">{text().t("me.wishlist.exchange")}</span>
              <span class="font-mono text-xs text-muted">
                {pulls >= gacha.exchangeCost
                  ? text().t("me.wishlist.exchangeReady")
                  : text().f("me.wishlist.exchangeLeft", { count: gacha.exchangeCost - pulls })}
              </span>
            </p>
          {/if}
        </section>
      {/each}

      {#if waiting.length > 0 || loading}
        <Section title={text().t("me.wishlist.waiting")} meta={String(waiting.length)}>
          <RowList>
            {#each waiting as card (card.id)}
              <li>
                <LayerLink
                  href={`/card/${region}/${card.id}`}
                  class="flex items-center gap-3 bg-surf px-3 py-2 hover:text-hi"
                >
                  <CardThumb {card} region={thumbRegion} alt="" class="w-12 shrink-0" />
                  <span class="flex min-w-0 flex-1 flex-col gap-0.5">
                    <span class="truncate text-sm font-bold">{card.prefix}</span>
                    {#if card.characterId}<CharacterTag
                        id={card.characterId}
                        size={16}
                        class="text-xs text-muted"
                      />{/if}
                  </span>
                </LayerLink>
              </li>
            {/each}
          </RowList>
        </Section>
      {/if}
    {/if}
  </div>
{/if}
