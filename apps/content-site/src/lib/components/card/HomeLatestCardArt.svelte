<script lang="ts">
  import type { LatestCardArt } from "#lib/domain/home-latest.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import { CardFrameOverlay, type CardTrainingMetadata } from "@platform/ui-shell";

  /**
   * The art inside a home latest-card stage. The frame, stars, and attribute wait until
   * the art has loaded or failed, so they never float on an empty stage.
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

  let settled = $state(false);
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
    bind:settled
  />
{/if}
{#if !art.src || settled}
  <CardFrameOverlay {card} />
{/if}
