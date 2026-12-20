<script lang="ts">
  // Me › Owned: every owned card as a toggle. Cards switched off stay in view (to switch back)
  // until the visitor leaves; cards added in bulk carry a "New" mark until toggled.
  import CharacterTag from "#lib/components/content/CharacterTag.svelte";
  import { THUMB_GRID } from "#lib/components/content/thumb-grid.js";
  import { untrack } from "svelte";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import { rarityName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import { openLayer } from "#lib/layers/controller.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { Region } from "@platform/sekai-domain";
  import { hit } from "#lib/motion/hit.js";
  import { CARD_PAGE_SIZE } from "#lib/card-paging.js";
  import ShowMore from "#lib/views/library/ShowMore.svelte";
  import { ownedOrder, thumbRegion, type MeCard } from "./me-data.js";

  let {
    byId,
    region,
    loading,
    failed
  }: {
    region: Region;
    byId: ReadonlyMap<number, MeCard>;
    loading: boolean;
    failed: boolean;
  } = $props();
  const account = $derived(local.account(region));

  const text = useText();

  // The order is fixed when a card first shows, so toggling never moves cards under the pointer.
  let rank = $state<Record<number, number>>({});
  $effect(() => {
    const owned = account.data.owned;
    untrack(() => {
      const fresh = owned.filter((id) => rank[id] === undefined);
      if (fresh.length === 0) return;
      const next = { ...rank };
      for (const id of fresh) next[id] = account.data.ownedAddedAt[id] ?? 0;
      rank = next;
    });
  });

  const shown = $derived(
    ownedOrder(
      Object.keys(rank)
        .map((id) => byId.get(Number(id)))
        .filter((card): card is MeCard => card !== undefined),
      rank
    )
  );

  // A page of cards at a time, as every card list shows them.
  let limit = $state(CARD_PAGE_SIZE);
  const visible = $derived(shown.slice(0, limit));
</script>

<div class="flex flex-col gap-3">
  <div class="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
    <p class="flex-1 font-mono text-xs text-muted">
      {text().f("me.owned.count", { count: account.data.owned.length })}
    </p>
  </div>

  {#if account.data.owned.length === 0 && shown.length === 0}
    <p class="lanes border border-dashed border-line2 bg-surf px-4 py-8 text-sm text-muted">
      {text().t("me.owned.empty")}
    </p>
  {:else if failed}
    <p class="border border-line bg-surf px-4 py-6 text-sm text-muted">
      {text().t("layer.failed")}
    </p>
  {:else}
    <ul class={[THUMB_GRID, "gap-x-2 gap-y-3"]}>
      {#each visible as card (card.id)}
        {@const owned = account.isOwned(card.id)}
        {@const fresh = owned && account.data.ownedAddedAt[card.id] !== undefined}
        {@const detail = owned ? account.cardDetail(card.id) : null}
        <li>
          <button
            type="button"
            aria-pressed={owned}
            aria-label={text().f("me.owned.cardLabel", {
              name: card.prefix,
              rarity: rarityName(text(), card.rarity)
            })}
            class="press group flex w-full flex-col gap-1 text-left"
            use:hit
            onclick={() => account.toggleOwned(card.id)}
          >
            <span class="relative block">
              <CardThumb
                {card}
                region={thumbRegion}
                trained={detail?.trained ?? false}
                dim={!owned}
                ring={local.isOshi(card.characterId ?? 0)}
                marks={detail ? { level: detail.level, masterRank: detail.masterRank } : null}
              />
              {#if fresh}
                <span
                  class="absolute top-1 right-1 border border-now bg-surf px-1 font-mono text-[10px] font-bold text-now"
                  >{text().t("me.owned.new")}</span
                >
              {/if}
            </span>
            <span
              class={[
                "chamfer self-start px-2 py-0.5 text-[11px] font-bold",
                owned ? "bg-brand text-brand-fg" : "bg-surf text-muted ring-1 ring-line2 ring-inset"
              ]}>{owned ? text().t("me.owned.owned") : text().t("me.owned.notOwned")}</span
            >
            {#if card.characterId}<CharacterTag
                id={card.characterId}
                size={16}
                class="text-[11px] text-muted group-hover:text-hi"
              />{/if}
          </button>
        </li>
      {/each}
      {#if loading}
        {#each Array.from({ length: Math.min(12, account.data.owned.length) }, (_, i) => i) as i (i)}
          <li class="aspect-square animate-pulse bg-line" aria-hidden="true"></li>
        {/each}
      {/if}
    </ul>
    <ShowMore
      list={{
        items: visible,
        hasNext: limit < shown.length,
        loading: false,
        failed: false,
        total: shown.length,
        more: async () => {
          limit += CARD_PAGE_SIZE;
        }
      }}
    />
  {/if}

  <div class="flex flex-wrap items-center justify-end gap-3 border-t border-line pt-3">
    <button
      type="button"
      class="chamfer press min-h-10 bg-brand px-4 text-sm font-bold text-brand-fg"
      use:hit
      onclick={() => openLayer("import")}>{text().t("me.owned.bulkAdd")}</button
    >
  </div>
</div>
