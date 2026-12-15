<script lang="ts">
  import { getLeaderCardAssetURL } from "#tools/lib/event-assets.js";
  import { cardStaticUrl } from "./assets.js";
  import { isBirthdayCard, rarityNumber, showsTrainedArt } from "./team-calc.js";
  import type { TeamBuilderIndexCard } from "./types.js";

  type Props = {
    card: Pick<TeamBuilderIndexCard, "assetbundleName" | "rarityType" | "attr"> | null;
    trained?: boolean;
    level?: number | null;
    masterRank?: number | null;
    alt: string;
  };

  let { card, trained = false, level = null, masterRank = null, alt }: Props = $props();

  const birthday = $derived(card ? isBirthdayCard(card) : false);
  const trainedArt = $derived(card ? showsTrainedArt(card, trained, level) : false);
  const thumb = $derived(
    card ? getLeaderCardAssetURL("thumbnail", card.assetbundleName, trainedArt, "jp") : null
  );
  const stars = $derived(card ? (birthday ? 1 : rarityNumber(card.rarityType)) : 0);
  const star = $derived(
    cardStaticUrl(
      `${birthday ? "rarity_birthday" : trainedArt ? "rarity_star_afterTraining" : "rarity_star_normal"}.png`
    )
  );
  const band = $derived(typeof level === "number" && level > 0);
</script>

{#if card}
  <svg
    class="block h-auto w-full"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 156 156"
    role="img"
    aria-label={alt}
  >
    {#if thumb}<image href={thumb} x="8" y="8" height="140" width="140" />{/if}
    {#if band}
      <rect x="0" y="119" width="156" height="35" fill="black" fill-opacity="0.8" />
      <text x="15" y="144" font-size="28" font-weight="lighter" fill="white">Lv.{level}</text>
    {/if}
    <image
      href={cardStaticUrl(`cardFrame_S_${birthday ? "bd" : rarityNumber(card.rarityType)}.png`)}
      x="0"
      y="0"
      height="156"
      width="156"
    />
    <image
      href={cardStaticUrl(`icon_attribute_${card.attr}.png`)}
      x="1"
      y="1"
      width="35"
      height="35"
    />
    {#each Array.from({ length: stars }, (_, index) => index) as index (index)}
      <image href={star} x={index * 26 + 10} y={band ? 87 : 118} width="28" height="28" />
    {/each}
    {#if typeof masterRank === "number" && Number.isInteger(masterRank) && masterRank >= 1 && masterRank <= 5}
      <image
        href={cardStaticUrl(`masterRank_S_${masterRank}.png`)}
        x="97"
        y="93"
        width="60"
        height="60"
      />
    {/if}
  </svg>
{:else}
  <div class="cv-skeleton cv-skeleton--rectangular aspect-square w-full" aria-label={alt}></div>
{/if}
