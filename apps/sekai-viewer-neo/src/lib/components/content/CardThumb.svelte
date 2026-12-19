<script lang="ts">
  // A card's square thumbnail as the game draws it: the art, the rarity frame, the attribute
  // icon and the stars (DESIGN.md › Game content: always framed).
  import rarityBirthdayUrl from "@platform/image-composer/assets/card-icons/rarity_birthday.png";
  import starTrainedUrl from "@platform/image-composer/assets/card-icons/rarity_star_afterTraining.png";
  import starNormalUrl from "@platform/image-composer/assets/card-icons/rarity_star_normal.png";
  import frame1Url from "@platform/image-composer/assets/card-frames/cardFrame_S_1.png";
  import frame2Url from "@platform/image-composer/assets/card-frames/cardFrame_S_2.png";
  import frame3Url from "@platform/image-composer/assets/card-frames/cardFrame_S_3.png";
  import frame4Url from "@platform/image-composer/assets/card-frames/cardFrame_S_4.png";
  import frameBirthdayUrl from "@platform/image-composer/assets/card-frames/cardFrame_S_bd.png";
  import masterRank1Url from "@platform/image-composer/assets/master-rank/masterRank_S_1.png";
  import masterRank2Url from "@platform/image-composer/assets/master-rank/masterRank_S_2.png";
  import masterRank3Url from "@platform/image-composer/assets/master-rank/masterRank_S_3.png";
  import masterRank4Url from "@platform/image-composer/assets/master-rank/masterRank_S_4.png";
  import masterRank5Url from "@platform/image-composer/assets/master-rank/masterRank_S_5.png";
  import { canTrain, rarityStars, trainedOnly, type Region } from "@platform/sekai-domain";
  import { attrIcon } from "#lib/content-labels.js";
  import { composedThumbnailUrl, type ThumbnailMarks } from "#lib/composed-image.js";
  import { assets } from "#lib/data/assets.js";

  export type ThumbCard = {
    readonly assetBundleName: string | null;
    readonly attr: string | null;
    readonly rarity: string | null;
    /** Comes already trained: only the trained art exists (`trainedOnly`). */
    readonly initialTrained?: boolean;
  };

  let {
    card,
    trained = false,
    region = "jp",
    alt = "",
    ring = false,
    dim = false,
    marks = null,
    class: className = ""
  }: {
    card: ThumbCard;
    /** Shows the trained art (3★ and 4★ only; always for a card that comes trained). */
    trained?: boolean;
    region?: Region;
    alt?: string;
    /** The teal ring of an oshi's card. */
    ring?: boolean;
    /** Not owned: drawn faded. */
    dim?: boolean;
    /** The visitor's level (the bar along the bottom) and master rank (the diamond). */
    marks?: ThumbnailMarks | null;
    class?: string;
  } = $props();

  const frames: Record<string, string> = {
    rarity_1: frame1Url,
    rarity_2: frame2Url,
    rarity_3: frame3Url,
    rarity_4: frame4Url,
    rarity_birthday: frameBirthdayUrl
  };

  const showTrained = $derived((trained && canTrain(card.rarity)) || trainedOnly(card));
  const stars = $derived(rarityStars(card.rarity));
  const star = $derived(
    card.rarity === "rarity_birthday"
      ? rarityBirthdayUrl
      : showTrained
        ? starTrainedUrl
        : starNormalUrl
  );
  // Thumbnails live in the JP bucket (the other buckets lack most of them); a card released
  // only outside Japan has its thumbnail in its own region's bucket, tried next.
  const sources = $derived(
    [...new Set(["jp", region] as const)]
      .map((server) => assets.cardThumbnail(card.assetBundleName, showTrained, server))
      .filter((url) => url !== null)
  );
  let attempt = $state(0);
  $effect(() => {
    void sources;
    attempt = 0;
  });
  const src = $derived(sources[attempt] ?? null);
  const failed = $derived(attempt >= sources.length);

  // One picture composed on the server (`/img`) draws the art with the frame and icons; when it
  // fails, the art is drawn under the layered frame and icons below.
  const composed = $derived(composedThumbnailUrl(card, region, showTrained, marks));
  const masterRanks = [
    masterRank1Url,
    masterRank2Url,
    masterRank3Url,
    masterRank4Url,
    masterRank5Url
  ];
  // The game's thumbnail (152 px, image-composer card-thumbnail.ts) on this 100-unit box: the
  // level bar is the bottom 32 px, the stars sit on it, the diamond is 54 px at the corner.
  const level = $derived(marks?.level ?? null);
  const diamond = $derived(masterRanks[(marks?.masterRank ?? 0) - 1] ?? null);
  const starY = $derived(level === null ? 73 : 57);
  let composedFailed = $state(false);
  $effect(() => {
    void composed;
    composedFailed = false;
  });
</script>

<div
  class={[
    "relative aspect-square overflow-hidden bg-line",
    ring && "outline-2 outline-offset-1 outline-hi",
    dim && "opacity-45",
    className
  ]}
>
  {#if composed && !composedFailed}
    <img
      src={composed}
      {alt}
      loading="lazy"
      decoding="async"
      class="absolute inset-0 size-full"
      onerror={() => (composedFailed = true)}
    />
  {:else}
    {#if src && !failed}
      <img
        {src}
        {alt}
        loading="lazy"
        decoding="async"
        class="absolute inset-[4%] size-[92%] object-cover"
        onerror={() => (attempt += 1)}
      />
    {/if}
    <svg class="absolute inset-0 size-full" viewBox="0 0 100 100" aria-hidden="true">
      {#if frames[card.rarity ?? ""]}
        <image href={frames[card.rarity ?? ""]} width="100" height="100" />
      {/if}
      {#if attrIcon(card.attr)}
        <image href={attrIcon(card.attr)} x="0" y="0" width="29" height="29" />
      {/if}
      {#if level !== null}
        <rect y="79" width="100" height="21" fill="#444466" />
        <text x="6" y="95" fill="#fff" font-size="13" font-weight="900" class="font-display"
          >Lv.{level}</text
        >
      {/if}
      {#each Array.from({ length: stars }, (_, index) => index) as index (index)}
        <image href={star} x={2 + index * 21} y={starY} width="22" height="22" />
      {/each}
      {#if diamond}
        <image href={diamond} x="64.5" y="64.5" width="35.5" height="35.5" />
      {/if}
    </svg>
  {/if}
</div>
