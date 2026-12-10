<script lang="ts">
  import type { LatestCardArt } from "#lib/domain/home-latest.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import { CardFrameOverlay, type CardTrainingMetadata } from "@platform/ui-shell";

  /**
   * The art inside a home latest-card stage. The frame, stars, and attribute are drawn at
   * once; the art fades in under them.
   */
  let {
    card,
    art,
    fallbackLabel
  }: {
    card: CardTrainingMetadata & { attr: string | null };
    art: LatestCardArt;
    fallbackLabel: string;
  } = $props();
</script>

{#if art.src}
  <AssetImage
    src={art.src}
    fallbackSrc={art.fallbackSrc ?? undefined}
    alt=""
    {fallbackLabel}
    loadMode="visible"
    imageClass="size-full object-cover"
    buttonClass="block size-full"
  />
{/if}
<CardFrameOverlay {card} />
