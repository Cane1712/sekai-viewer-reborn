<script lang="ts">
  import {
    getCardFrameLabel,
    getCardThumbnailPresentation,
    type CardFrameLabels
  } from "#lib/components/card/card-presentation.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { CardThumbnail } from "@platform/ui-shell";
  import Icon from "@iconify/svelte";
  import { resolve } from "$app/paths";

  export type GachaPickupCard = {
    cardId: string | null;
    weight: number | null;
    title: string | null;
    assetBundleName: string | null;
    attr: string | null;
    rarityType: string | null;
    initialSpecialTrainingStatus?: string | null;
  };

  let {
    pickupCards,
    region,
    title,
    weightLabel,
    noPickupsLabel,
    cardAltSuffix,
    cardAltFallbackLabel,
    cardFrameLabels
  }: {
    pickupCards: GachaPickupCard[];
    region: SupportedRegion;
    title: string;
    weightLabel: string;
    noPickupsLabel: string;
    cardAltSuffix: string;
    cardAltFallbackLabel: string;
    /** Names the rarity and attribute that the decorative frame shows. */
    cardFrameLabels?: CardFrameLabels;
  } = $props();

  const getCardDetailHref = (cardId: string): string =>
    resolve("/card/[region]/[id]", { region, id: cardId });

  const rarityValueByType: Record<string, number> = {
    rarity_1: 1,
    rarity_2: 2,
    rarity_3: 3,
    rarity_4: 4,
    rarity_birthday: 1
  };

  const getRarityValue = (rarityType: string | null): number =>
    rarityType ? (rarityValueByType[rarityType] ?? 0) : 0;
</script>

<article class="card content-card-shell shadow-sm">
  <div class="card-body gap-4 p-3 sm:p-5">
    <p
      class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"
    >
      <Icon
        icon="mdi:cards-outline"
        class="size-4 shrink-0 translate-y-[0.5px]"
        aria-hidden="true"
      />
      <span>{title}</span>
    </p>

    {#if pickupCards.length === 0}
      <div class="content-card-inset rounded-lg px-3 sm:px-4 py-6 text-center text-sm opacity-70">
        {noPickupsLabel}
      </div>
    {:else}
      <ul class="grid grid-cols-3 gap-x-2.5 gap-y-3 sm:grid-cols-4 md:grid-cols-6">
        {#each pickupCards as pickup, index (pickup.cardId ?? `pickup-${index}`)}
          <li class="min-w-0">
            {#if pickup.cardId}
              {@const frameLabel = cardFrameLabels
                ? getCardFrameLabel(pickup, cardFrameLabels)
                : ""}
              <a
                href={getCardDetailHref(pickup.cardId)}
                class="group block min-w-0 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                <CardThumbnail
                  {...getCardThumbnailPresentation(pickup, region)}
                  alt={pickup.title
                    ? `${pickup.title} ${cardAltSuffix}`
                    : cardAltFallbackLabel.replace("{id}", String(pickup.cardId))}
                  fallbackLabel={pickup.cardId ?? ""}
                  attr={pickup.attr}
                  rarityType={pickup.rarityType}
                  rarityCount={pickup.rarityType === "rarity_birthday"
                    ? 1
                    : getRarityValue(pickup.rarityType)}
                  showFrame={true}
                  showIcons={true}
                  loadMode="visible"
                  maxSize={null}
                  containerClass="relative aspect-square w-full overflow-hidden rounded-lg bg-(--archive-surface-sunken)"
                  imageClass="size-full object-cover transition-[filter] duration-200 group-hover:brightness-105 motion-reduce:transition-none in-data-low-motion:transition-none"
                />
                {#if frameLabel}<span class="sr-only">{frameLabel}</span>{/if}
                {#if pickup.title}
                  <!-- The thumbnail's alt text already names the card for assistive technology. -->
                  <span
                    class="mt-1.5 block truncate text-center text-xs font-semibold text-(--archive-text-strong) group-hover:text-primary"
                    aria-hidden="true">{pickup.title}</span
                  >
                {/if}
                {#if pickup.weight !== null && pickup.weight !== undefined}
                  <span
                    class="block truncate text-center text-xs text-(--archive-text-muted) tabular-nums"
                    >{weightLabel} {pickup.weight}</span
                  >
                {/if}
              </a>
            {:else}
              <div
                class="flex aspect-square items-center justify-center rounded-lg bg-(--archive-surface-sunken) text-xs text-(--archive-text-muted)"
              >
                ?
              </div>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  </div>
</article>
