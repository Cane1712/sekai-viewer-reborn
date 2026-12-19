<!-- Trained art shows for `trained`, or for a level above the card's normal maximum. With composed
     pictures on, the thumbnail is one picture from `/img`; the layers are drawn for a power band,
     a value the picture cannot name, or a picture that fails to load. -->
<script lang="ts">
  import { getCardThumbnailAssetURL } from "#content/lib/assets/index.js";
  import {
    cardAttrIconURL,
    cardFrameURL,
    cardRarityNumber,
    cardStarCount,
    cardStarURL,
    isBirthdayCard,
    masterRankIconURL
  } from "#classic/card-type.js";
  import { getClassicComposedCardThumbnailURL } from "#classic/composed-image.js";
  import { ComposedPictureLoad, requestedSrc } from "#classic/composed-picture.svelte.js";

  type Props = {
    card: {
      assetBundleName: string | null;
      rarityType: string | null;
      attr: string | null;
    };
    trained?: boolean;
    level?: number | null;
    power?: number | null;
    masterRank?: number | null;
    alt: string;
    class?: string;
  };

  let {
    card,
    trained = false,
    level = null,
    power = null,
    masterRank = null,
    alt,
    class: className = ""
  }: Props = $props();

  const MAX_NORMAL_LEVEL = [0, 20, 30, 40, 50];
  const showTrained = $derived.by(() => {
    const rarity = cardRarityNumber(card.rarityType);
    return (
      rarity >= 3 &&
      !isBirthdayCard(card) &&
      (trained || (level !== null && level > MAX_NORMAL_LEVEL[rarity]))
    );
  });
  const thumb = $derived(
    card.assetBundleName ? getCardThumbnailAssetURL(card.assetBundleName, showTrained, "jp") : null
  );
  const attrIcon = $derived(cardAttrIconURL(card.attr));
  const star = $derived(cardStarURL(card, showTrained));
  const stars = $derived(cardStarCount(card));
  const band = $derived(level !== null || power !== null);
  const rankIcon = $derived(masterRank ? masterRankIconURL(masterRank) : null);
  const composedSrc = $derived(
    power === null
      ? getClassicComposedCardThumbnailURL(card, "jp", showTrained, {
          level,
          masterRank: masterRank || null
        })
      : null
  );
  const composed = new ComposedPictureLoad(() => composedSrc);
</script>

{#if composed.src}
  {#key composed.attempt}
    <img
      src={composed.src}
      {alt}
      class={["block aspect-square h-auto w-full", className]}
      width="152"
      height="152"
      loading="lazy"
      decoding="async"
      style:visibility={composed.waiting ? "hidden" : undefined}
      onerror={(event) => composed.fail(requestedSrc(event))}
    />
  {/key}
{:else}
  <svg
    class={["block h-auto w-full", className]}
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 156 156"
    role="img"
    aria-label={alt}
  >
    {#if thumb}<image href={thumb} x="8" y="8" height="140" width="140" />{/if}
    {#if band}
      <rect x="0" y="119" width="156" height="35" fill="black" fill-opacity="0.8" />
    {/if}
    {#if level !== null}
      <text x="15" y="144" font-size="28" font-weight="lighter" fill="white">Lv.{level}</text>
    {/if}
    {#if power !== null}
      <text x="15" y="144" font-size="28" fill="white">{power}</text>
    {/if}
    <image href={cardFrameURL(card, "S")} x="0" y="0" height="156" width="156" />
    {#if attrIcon}<image href={attrIcon} x="1" y="1" width="35" height="35" />{/if}
    {#each Array.from({ length: stars }, (_, index) => index) as index (index)}
      <image href={star} x={index * 26 + 10} y={band ? 87 : 118} width="28" height="28" />
    {/each}
    {#if rankIcon}<image href={rankIcon} x="97" y="93" width="60" height="60" />{/if}
  </svg>
{/if}
