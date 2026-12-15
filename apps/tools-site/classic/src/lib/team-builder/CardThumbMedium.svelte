<script lang="ts">
  import { getCardCutoutAssetURL } from "./assets.js";
  import { cardStaticUrl } from "./assets.js";
  import { isBirthdayCard, rarityNumber, showsTrainedArt } from "./team-calc.js";
  import type { TeamBuilderIndexCard } from "./types.js";

  type Props = {
    card: Pick<TeamBuilderIndexCard, "assetbundleName" | "rarityType" | "attr"> | null;
    trained: boolean;
    level: number;
    masterRank: number;
    alt: string;
  };

  let { card, trained, level, masterRank, alt }: Props = $props();

  const uid = $props.id();
  const patternId = `${uid}-medium-thumb`;
  const birthday = $derived(card ? isBirthdayCard(card) : false);
  const trainedArt = $derived(card ? showsTrainedArt(card, trained, level) : false);
  const art = $derived(
    card ? getCardCutoutAssetURL(card.assetbundleName, !birthday && trainedArt) : null
  );
  const stars = $derived(card ? (birthday ? 1 : rarityNumber(card.rarityType)) : 0);
  const star = $derived(
    cardStaticUrl(
      `${birthday ? "rarity_birthday" : trainedArt ? "rarity_star_afterTraining" : "rarity_star_normal"}.png`
    )
  );
  const rankBadge = $derived(Number.isInteger(masterRank) && masterRank >= 1 && masterRank <= 5);
</script>

{#if card}
  <svg
    class="block h-auto w-full"
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 330 520"
    role="img"
    aria-label={alt}
  >
    <defs>
      <pattern id={patternId} width="330" height="520" patternUnits="userSpaceOnUse">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 330 520">
          {#if art}
            <image preserveAspectRatio="none" href={art} x="-80" y="0" height="520" width="520" />
          {/if}
          <rect x="0" y="450" width="330" height="70" fill="black" fill-opacity="0.8" />
          <text x="30" y="493" font-size="50" fill="white">{level ? `Lv.${level}` : ""}</text>
          <image
            href={cardStaticUrl(
              `cardFrame_M_${birthday ? "bd" : rarityNumber(card.rarityType)}.png`
            )}
            x="0"
            y="0"
            height="520"
            width="330"
          />
          <image
            href={cardStaticUrl(`icon_attribute_${card.attr}.png`)}
            x="9"
            y="12"
            width="50"
            height="50"
          />
          {#each Array.from({ length: stars }, (_, index) => index) as index (index)}
            <image href={star} x={index * 50 + 16} y="395" width="50" height="50" />
          {/each}
          {#if rankBadge}
            <image
              href={cardStaticUrl(`masterRank_S_${masterRank}.png`)}
              x="225"
              y="415"
              width="95"
              height="95"
            />
          {/if}
        </svg>
      </pattern>
    </defs>
    <rect x="4" y="4" rx="30" ry="30" width="322" height="512" fill={`url(#${patternId})`} />
  </svg>
{:else}
  <div class="cv-skeleton cv-skeleton--rectangular w-full" style="aspect-ratio: 330 / 520"></div>
{/if}
