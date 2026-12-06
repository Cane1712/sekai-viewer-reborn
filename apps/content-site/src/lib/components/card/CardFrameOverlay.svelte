<script lang="ts">
  import { asset } from "$app/paths";
  import { getDynamicStaticAssetURL } from "#lib/assets/static.js";
  import { getCardAttrIconPath } from "#lib/components/card/card-presentation.js";
  import {
    resolveCardRarityCount,
    resolveCardTrained,
    type CardTrainingMetadata
  } from "@platform/ui-shell/card-thumbnail";

  /**
   * In-game large card frame plus the attribute icon and rarity stars, laid over an
   * about 16:9 card art stage (the frame PNGs are 940×530). The parent positions it with
   * `relative isolate` and renders the art underneath. Decorative: the parent must also
   * name the rarity and attribute in text (see `getCardFrameLabel`). Positions are fixed
   * like the in-game art and do not mirror in RTL.
   */
  let {
    card,
    trained = false,
    split = false
  }: {
    card: CardTrainingMetadata & { attr: string | null };
    /** Show trained stars in the single column, for trained art (trained-only cards always do). */
    trained?: boolean;
    /**
     * Show a second, trained star column on the right for split normal/trained art.
     * Only for trainable cards that have both artworks: never pass it for trained-only
     * cards, whose single column already shows trained stars.
     */
    split?: boolean;
  } = $props();

  const isBirthday = $derived(card.rarityType === "rarity_birthday");
  const rarityCount = $derived(resolveCardRarityCount(card.rarityType));
  const frameUrl = $derived(
    rarityCount > 0
      ? getDynamicStaticAssetURL(`card_frame/cardFrame_L_${isBirthday ? "bd" : rarityCount}.png`)
      : null
  );
  const attrIconPath = $derived(getCardAttrIconPath(card.attr));
  const attrIconUrl = $derived(attrIconPath ? getDynamicStaticAssetURL(attrIconPath) : null);

  const getRarityIconUrl = (trained: boolean): string | null => {
    if (isBirthday) {
      return asset("card_rarity/rarity_birthday.png");
    }

    if (rarityCount <= 0) {
      return null;
    }

    return asset(
      resolveCardTrained(card, trained)
        ? "card_rarity/rarity_star_afterTraining.png"
        : "card_rarity/rarity_star_normal.png"
    );
  };
  const normalRarityIconUrl = $derived(getRarityIconUrl(trained && !split));
  const trainedRarityIconUrl = $derived(getRarityIconUrl(true));
</script>

{#if frameUrl}
  <img
    src={frameUrl}
    alt=""
    aria-hidden="true"
    class="pointer-events-none absolute inset-0 z-10 size-full object-fill"
    loading="lazy"
    decoding="async"
  />
{/if}
<svg
  class="pointer-events-none absolute inset-0 z-20 size-full"
  viewBox="0 0 160 90"
  aria-hidden="true"
>
  {#if attrIconUrl}
    <image href={attrIconUrl} x="0" y="0" width="21" height="21" class="drop-shadow"></image>
  {/if}
  {#if normalRarityIconUrl && rarityCount > 0}
    <g class={split ? "card-grid-rarity-stack card-grid-rarity-stack-left" : ""}>
      {#each Array.from(Array(rarityCount).keys()) as index (`rarity-large-normal-${index}`)}
        <image
          href={normalRarityIconUrl}
          x="5"
          y={71 - index * 13}
          width="14"
          height="14"
          class="drop-shadow"
        ></image>
      {/each}
    </g>
  {/if}
  {#if split && trainedRarityIconUrl && rarityCount > 0}
    <g class="card-grid-rarity-stack card-grid-rarity-stack-right">
      {#each Array.from(Array(rarityCount).keys()) as index (`rarity-large-trained-${index}`)}
        <image
          href={trainedRarityIconUrl}
          x="141"
          y={71 - index * 13}
          width="14"
          height="14"
          class="drop-shadow"
        ></image>
      {/each}
    </g>
  {/if}
</svg>
