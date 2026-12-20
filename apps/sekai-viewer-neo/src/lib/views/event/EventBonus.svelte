<script lang="ts">
  // Event › Bonus (spec III.2.c): the bonus characters and attribute, the visitor's owned cards
  // that match (full matches first) and the event's new cards.
  import CharacterList from "#lib/components/content/CharacterList.svelte";
  import { THUMB_GRID } from "#lib/components/content/thumb-grid.js";
  import CardThumb from "#lib/components/content/CardThumb.svelte";
  import Section from "#lib/components/content/Section.svelte";
  import { attrColors, attrName } from "#lib/content-labels.js";
  import { useText } from "#lib/i18n/context.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import type { EventDetailData } from "#lib/server/loaders/events.js";
  import LayerLink from "../LayerLink.svelte";
  import type { OwnedBonusCard } from "./event-data.js";

  let {
    data,
    owned,
    ownedLoading,
    failed
  }: {
    data: EventDetailData;
    owned: readonly OwnedBonusCard[];
    ownedLoading: boolean;
    failed: boolean;
  } = $props();
  const text = useText();

  const region = $derived(data.region);
  const account = $derived(local.account(region));
  const yours = $derived(owned.filter((card) => card.match.kind !== "attr"));
  const full = $derived(
    data.bonus.deck.find((row) => row.characterId !== null && row.attr !== null)
  );
  const characterRate = $derived(
    data.bonus.deck.find((row) => row.characterId !== null && row.attr === null)?.rate ?? null
  );
</script>

<Section title={text().t("event.bonus.title")}>
  <div class="flex flex-wrap items-center gap-2">
    <CharacterList ids={data.bonus.characters} size={40} class="min-w-0 flex-1 basis-60" />
    {#if data.bonus.attr}
      <span
        class="inline-flex min-h-9 items-center gap-1.5 border border-line bg-surf px-3 text-sm font-bold"
      >
        <span
          class="size-2.5 rounded-full"
          style:background={attrColors[data.bonus.attr]}
          aria-hidden="true"
        ></span>
        {attrName(text(), data.bonus.attr)}
      </span>
    {/if}
  </div>
  {#if full || characterRate !== null}
    <p class="font-mono text-xs text-muted">
      {#if full}{text().f("event.bonus.rateFull", { rate: full.rate })}{/if}
      {#if full && characterRate !== null}·{/if}
      {#if characterRate !== null}{text().f("event.bonus.rateCharacter", {
          rate: characterRate
        })}{/if}
    </p>
  {/if}
</Section>

<Section
  title={text().f("event.bonus.yours", { count: yours.length })}
  meta={yours.length > 0 ? text().t("event.bonus.fullFirst") : undefined}
>
  {#if ownedLoading}
    <div class={[THUMB_GRID, "gap-2"]} aria-busy="true">
      {#each [0, 1, 2, 3] as index (index)}<div
          class="aspect-square animate-pulse bg-line"
        ></div>{/each}
    </div>
  {:else if failed}
    <p class="text-sm text-muted">{text().t("event.bonus.failed")}</p>
  {:else if yours.length === 0}
    <p class="lanes border border-dashed border-line2 p-4 text-sm text-muted">
      {text().t(account.data.owned.length > 0 ? "event.bonus.noneMatch" : "event.bonus.empty")}
    </p>
  {:else}
    <ul class={[THUMB_GRID, "gap-2"]}>
      {#each yours as card (card.id)}
        <li class="flex flex-col gap-1">
          <LayerLink href={`/card/${region}/${card.id}`} class="block" title={card.prefix}>
            <CardThumb
              {card}
              {region}
              alt={card.prefix}
              ring={local.isOshi(card.characterId ?? 0)}
            />
          </LayerLink>
          <span
            class={[
              "truncate text-center text-[11px] font-bold",
              card.match.kind === "full" ? "text-hi" : "text-muted"
            ]}
            >{text().t(
              card.match.kind === "full" ? "event.bonus.tagFull" : "event.bonus.tagCharacter"
            )}</span
          >
        </li>
      {/each}
    </ul>
  {/if}
  <a
    href="/me?tab=owned"
    class="chamfer press inline-flex min-h-10 items-center gap-1.5 self-start bg-surf px-3 text-sm font-bold ring-1 ring-line2 ring-inset hover:text-hi"
    >{text().t("event.bonus.editOwned")} <span aria-hidden="true">›</span></a
  >
</Section>

{#if data.cards.length > 0}
  <Section title={text().t("event.bonus.newCards")}>
    <ul class={[THUMB_GRID, "gap-2"]}>
      {#each data.cards as card (card.cardId)}
        <li>
          <LayerLink href={`/card/${region}/${card.cardId}`} class="block" title={card.prefix}>
            <CardThumb {card} {region} alt={card.prefix} />
          </LayerLink>
        </li>
      {/each}
    </ul>
  </Section>
{/if}
