<script lang="ts">
  // Now's wishlist band: a running gacha holds cards the visitor wants (Me › Want). Shows the
  // cards, the gacha, the time left and the chance with the visitor's crystals; leads to Me › Want.
  import { chanceAtLeastOne, pullTarget, type Region } from "@platform/sekai-domain";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import { formatPercent, remaining } from "#lib/format.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { WantedGacha } from "#lib/server/loaders/wanted.js";
  import { loadCardIndex, loadWanted } from "../me/me-api.svelte.js";
  import { thumbRegion, type MeCard } from "../me/me-data.js";

  let { region, now }: { region: Region; now: number } = $props();
  const account = $derived(local.account(region));
  const text = useText();

  const PULL = 300;

  let found = $state<{ key: string; gacha: WantedGacha; cards: MeCard[] } | null>(null);
  const key = $derived(`${region}:${account.data.wanted.join(",")}`);
  $effect(() => {
    const current = key;
    const ids = [...account.data.wanted];
    if (ids.length === 0) return;
    let live = true;
    Promise.all([loadWanted(region, ids), loadCardIndex(region)]).then(
      ([gachas, index]) => {
        // The likeliest gacha where a wanted card is picked up (the list comes likeliest first).
        const gacha = gachas.find((item) => item.cards.some((card) => card.pickup));
        if (!live || !gacha) return;
        const byId = new Map(index.map((card) => [card.id, card]));
        found = {
          key: current,
          gacha,
          cards: gacha.cards
            .map((card) => byId.get(card.id))
            .filter((card): card is MeCard => card !== undefined)
        };
      },
      () => {}
    );
    return () => {
      live = false;
    };
  });
  const shown = $derived(found?.key === key ? found : null);
  const left = $derived(shown?.gacha.endAt ? remaining(shown.gacha.endAt, now) : null);
  const pulls = $derived(
    shown ? Math.floor((account.data.crystals ?? 0) / (shown.gacha.crystalsPerPull ?? PULL)) : 0
  );
  const chance = $derived(
    shown
      ? chanceAtLeastOne(
          pullTarget(shown.gacha.cards, shown.gacha.guarantee?.level ?? 0),
          pulls,
          shown.gacha.guarantee
        )
      : 0
  );
  const detail = $derived(
    [
      left ? text().f("now.wanted.left", { days: left.days, clock: left.clock }) : null,
      pulls > 0
        ? text().f("now.wanted.chance", {
            count: pulls,
            chance: formatPercent(chance, text().locale)
          })
        : text().t("now.wanted.setCrystals")
    ]
      .filter(Boolean)
      .join(" · ")
  );
</script>

{#if shown}
  <a
    href="/me?tab=wishlist"
    class="chamfer press flex min-h-14 items-center gap-3 bg-ap px-3 py-2 text-ap-fg"
  >
    <span class="flex shrink-0">
      {#each shown.cards.slice(0, 3) as card, index (card.id)}
        <CardThumb
          {card}
          region={thumbRegion}
          class={index > 0 ? "-ml-2 w-9 outline-2 outline-white" : "w-9 outline-2 outline-white"}
        />
      {/each}
    </span>
    <span class="flex min-w-0 flex-1 flex-col gap-0.5">
      <span class="truncate text-sm font-black">
        {text().f("now.wanted.title", { count: shown.gacha.cards.length, gacha: shown.gacha.name })}
      </span>
      <span class="truncate font-mono text-xs">
        {detail}
      </span>
    </span>
    <span class="text-lg font-black" aria-hidden="true">›</span>
  </a>
{/if}
