<script lang="ts">
  import {
    CARD_LANDSCAPE_ATTR_ICON,
    CARD_LANDSCAPE_HEIGHT,
    CARD_LANDSCAPE_MASTER_RANK,
    CARD_LANDSCAPE_STAR,
    CARD_LANDSCAPE_WIDTH,
    getCardLandscapeStarY,
    isCardMasterRank,
    type CardMasterRank
  } from "@platform/image-composer";
  import { getCardLargeAttrIconUrl } from "./card-attr-icons";
  import rarityBirthdayUrl from "@platform/image-composer/assets/card-icons/rarity_birthday.png";
  import rarityStarAfterTrainingUrl from "@platform/image-composer/assets/card-icons/rarity_star_afterTraining.png";
  import rarityStarNormalUrl from "@platform/image-composer/assets/card-icons/rarity_star_normal.png";
  import frame1Url from "@platform/image-composer/assets/card-frames/cardFrame_L_1.png";
  import frame2Url from "@platform/image-composer/assets/card-frames/cardFrame_L_2.png";
  import frame3Url from "@platform/image-composer/assets/card-frames/cardFrame_L_3.png";
  import frame4Url from "@platform/image-composer/assets/card-frames/cardFrame_L_4.png";
  import frameBirthdayUrl from "@platform/image-composer/assets/card-frames/cardFrame_L_bd.png";
  import masterRank1Url from "@platform/image-composer/assets/master-rank/masterRank_L_1.png";
  import masterRank2Url from "@platform/image-composer/assets/master-rank/masterRank_L_2.png";
  import masterRank3Url from "@platform/image-composer/assets/master-rank/masterRank_L_3.png";
  import masterRank4Url from "@platform/image-composer/assets/master-rank/masterRank_L_4.png";
  import masterRank5Url from "@platform/image-composer/assets/master-rank/masterRank_L_5.png";
  import {
    resolveCardRarityCount,
    resolveCardTrained,
    type CardTrainingMetadata
  } from "./card-thumbnail-data";

  /**
   * In-game large card frame plus the attribute icon, rarity stars and optional master rank,
   * laid over an about 16:9 card art stage. The overlay is the game's 940×530 card
   * (`UIPartsCardSmallStill`), stretched with the frame to the stage: the geometry comes from
   * `@platform/image-composer`, which draws the same card as one picture. The parent positions
   * it with `relative isolate` and renders the art underneath. Decorative: the parent must also
   * name the rarity and attribute in text. Positions are fixed like the in-game art and do not
   * mirror in RTL.
   */
  let {
    card,
    trained = false,
    split = false,
    masterRank = null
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
    /**
     * The master rank (1–5) whose diamond is drawn at the bottom right; none without one, and
     * none for rank 0, as in the game. It shares that corner with the `split` trained column, so
     * pass at most one of them.
     */
    masterRank?: number | null;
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
  const attrIconUrl = $derived(getCardLargeAttrIconUrl(card.attr));
  const masterRankUrls: Readonly<Record<CardMasterRank, string>> = {
    1: masterRank1Url,
    2: masterRank2Url,
    3: masterRank3Url,
    4: masterRank4Url,
    5: masterRank5Url
  };
  const masterRankUrl = $derived(
    masterRank !== null && isCardMasterRank(masterRank) ? masterRankUrls[masterRank] : null
  );
  // The split trained column mirrors the in-game column at the right edge.
  const trainedColumnX = CARD_LANDSCAPE_WIDTH - CARD_LANDSCAPE_STAR.x - CARD_LANDSCAPE_STAR.size;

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
<!-- `preserveAspectRatio="none"` keeps the icons on the frame, which also fills the stage. -->
<svg
  class="pointer-events-none absolute inset-0 z-20 size-full"
  viewBox={`0 0 ${CARD_LANDSCAPE_WIDTH} ${CARD_LANDSCAPE_HEIGHT}`}
  preserveAspectRatio="none"
  aria-hidden="true"
>
  {#if attrIconUrl}
    <image
      href={attrIconUrl}
      x={CARD_LANDSCAPE_ATTR_ICON.x}
      y={CARD_LANDSCAPE_ATTR_ICON.y}
      width={CARD_LANDSCAPE_ATTR_ICON.width}
      height={CARD_LANDSCAPE_ATTR_ICON.height}
    ></image>
  {/if}
  {#if normalRarityIconUrl && rarityCount > 0}
    <g class={split ? "card-grid-rarity-stack card-grid-rarity-stack-left" : ""}>
      {#each Array.from(Array(rarityCount).keys()) as index (`rarity-large-normal-${index}`)}
        <image
          href={normalRarityIconUrl}
          x={CARD_LANDSCAPE_STAR.x}
          y={getCardLandscapeStarY(index)}
          width={CARD_LANDSCAPE_STAR.size}
          height={CARD_LANDSCAPE_STAR.size}
        ></image>
      {/each}
    </g>
  {/if}
  {#if split && trainedRarityIconUrl && rarityCount > 0}
    <g class="card-grid-rarity-stack card-grid-rarity-stack-right">
      {#each Array.from(Array(rarityCount).keys()) as index (`rarity-large-trained-${index}`)}
        <image
          href={trainedRarityIconUrl}
          x={trainedColumnX}
          y={getCardLandscapeStarY(index)}
          width={CARD_LANDSCAPE_STAR.size}
          height={CARD_LANDSCAPE_STAR.size}
        ></image>
      {/each}
    </g>
  {/if}
  {#if masterRankUrl}
    <image
      href={masterRankUrl}
      x={CARD_LANDSCAPE_MASTER_RANK.x}
      y={CARD_LANDSCAPE_MASTER_RANK.y}
      width={CARD_LANDSCAPE_MASTER_RANK.size}
      height={CARD_LANDSCAPE_MASTER_RANK.size}
    ></image>
  {/if}
</svg>
