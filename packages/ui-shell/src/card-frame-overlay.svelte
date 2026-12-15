<script lang="ts">
  import { getCardAttrIconUrl } from "./card-attr-icons";
  import rarityBirthdayUrl from "@platform/image-composer/assets/card-icons/rarity_birthday.png";
  import rarityStarAfterTrainingUrl from "@platform/image-composer/assets/card-icons/rarity_star_afterTraining.png";
  import rarityStarNormalUrl from "@platform/image-composer/assets/card-icons/rarity_star_normal.png";
  import frame1Url from "@platform/image-composer/assets/card-frames/cardFrame_L_1.png";
  import frame2Url from "@platform/image-composer/assets/card-frames/cardFrame_L_2.png";
  import frame3Url from "@platform/image-composer/assets/card-frames/cardFrame_L_3.png";
  import frame4Url from "@platform/image-composer/assets/card-frames/cardFrame_L_4.png";
  import frameBirthdayUrl from "@platform/image-composer/assets/card-frames/cardFrame_L_bd.png";
  import {
    resolveCardRarityCount,
    resolveCardTrained,
    type CardTrainingMetadata
  } from "./card-thumbnail-data";

  /**
   * In-game large card frame plus the attribute icon and rarity stars, laid over an
   * about 16:9 card art stage (the frame PNGs are 940×530). The parent positions it with
   * `relative isolate` and renders the art underneath. Decorative: the parent must also
   * name the rarity and attribute in text. Positions are fixed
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
  const frameUrlByLevel: Record<string, string> = {
    "1": frame1Url,
    "2": frame2Url,
    "3": frame3Url,
    "4": frame4Url,
    bd: frameBirthdayUrl
  };
  const frameUrl = $derived(
    rarityCount > 0 ? frameUrlByLevel[isBirthday ? "bd" : String(rarityCount)] : null
  );
  const attrIconUrl = $derived(getCardAttrIconUrl(card.attr));

  const getRarityIconUrl = (trained: boolean): string | null => {
    if (isBirthday) {
      return rarityBirthdayUrl;
    }

    if (rarityCount <= 0) {
      return null;
    }

    return resolveCardTrained(card, trained) ? rarityStarAfterTrainingUrl : rarityStarNormalUrl;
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
