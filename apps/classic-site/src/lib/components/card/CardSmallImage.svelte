<!-- A trainable card shows its normal art on the left half and its trained art on the right half;
     hovering one half widens it to the whole card. -->
<script lang="ts">
  import { getCardSmallAssetURL } from "#content/lib/assets/index.js";
  import {
    cardAttrIconURL,
    cardFrameURL,
    cardStarCount,
    cardStarURL,
    isBirthdayCard,
    isTrainableCard,
    isTrainedOnlyCard
  } from "#classic/card-type.js";

  type Props = {
    card: {
      assetBundleName: string | null;
      rarityType: string | null;
      attr: string | null;
      initialSpecialTrainingStatus: string | null;
    };
    alt: string;
  };

  let { card, alt }: Props = $props();

  const trainable = $derived(isTrainableCard(card));
  const trainedOnly = $derived(isTrainedOnlyCard(card));
  const split = $derived(trainable && !isBirthdayCard(card) && !trainedOnly);
  const art = (trained: boolean): string | null =>
    card.assetBundleName ? getCardSmallAssetURL(card.assetBundleName, trained, "jp") : null;
  const attrIcon = $derived(cardAttrIconURL(card.attr));
  const star = $derived(cardStarURL(card, trainable));
  const stars = $derived(cardStarCount(card));
  let hover = $state<"left" | "right" | null>(null);
</script>

<div class="relative w-full overflow-hidden" style:padding-bottom="56.25%">
  <div class="absolute inset-0">
    {#if split}
      <div
        class="absolute top-0 left-0 h-full overflow-hidden transition-[width] duration-500"
        style:width={hover === "left" ? "100%" : hover === "right" ? "0%" : "50%"}
      >
        <img
          src={art(false)}
          {alt}
          class="size-full object-cover object-center"
          loading="lazy"
          decoding="async"
        />
      </div>
      <div
        class="absolute top-0 right-0 h-full overflow-hidden transition-[width] duration-500"
        style:width={hover === "right" ? "100%" : hover === "left" ? "0%" : "50%"}
      >
        <img
          src={art(true)}
          alt=""
          class="size-full object-cover object-center"
          loading="lazy"
          decoding="async"
        />
      </div>
      <div
        class="absolute inset-y-0 left-0 z-5 w-1/2"
        role="presentation"
        onpointerenter={() => (hover = "left")}
        onpointerleave={() => (hover = null)}
      ></div>
      <div
        class="absolute inset-y-0 right-0 z-5 w-1/2"
        role="presentation"
        onpointerenter={() => (hover = "right")}
        onpointerleave={() => (hover = null)}
      ></div>
    {:else}
      <img
        src={art(trainedOnly)}
        {alt}
        class="absolute inset-0 size-full object-cover"
        loading="lazy"
        decoding="async"
      />
    {/if}
    <div class="pointer-events-none absolute inset-0 z-10">
      <img src={cardFrameURL(card, "L")} alt="" class="absolute inset-0 size-full" />
      {#if attrIcon}
        <img
          src={attrIcon}
          alt=""
          class="absolute"
          style="top: 2%; right: 1.5%; width: 8.6%; height: 15.3%"
        />
      {/if}
      <!-- A fixed 72px star column keeps every star about 20px whatever the card's size. -->
      <div class="absolute flex flex-col-reverse" style="bottom: 2.5%; left: 1.5%; width: 72px">
        {#each Array.from({ length: stars }, (_, index) => index) as index (index)}
          <img src={star} alt="" class="block" style="width: 28%" />
        {/each}
      </div>
    </div>
  </div>
</div>
