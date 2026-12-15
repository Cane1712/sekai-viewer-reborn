<script lang="ts">
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import SpoilerCard from "#classic/components/classic/SpoilerCard.svelte";
  import type { CardListViewMode } from "#content/lib/card-list-view.js";
  import { isBirthdayCard, isTrainableCard, isTrainedOnlyCard } from "#classic/card-type.js";
  import CardSmallImage from "./CardSmallImage.svelte";
  import CardThumb from "./CardThumb.svelte";

  type Props = {
    card: {
      id: string;
      prefix: string;
      assetBundleName: string | null;
      attr: string | null;
      rarityType: string | null;
      initialSpecialTrainingStatus: string | null;
      releaseAt: string | number | null;
      archivePublishedAt: string | number | null;
    };
    characterName: string;
    view: CardListViewMode;
    href: string;
    spoilerLabel: string;
    /** Names the normal and trained thumbnails. */
    thumbLabels: { normal: string; trained: string };
  };

  let { card, characterName, view, href, spoilerLabel, thumbLabels }: Props = $props();

  const showNormal = $derived(!isTrainedOnlyCard(card));
  const showTrained = $derived(isTrainableCard(card) && !isBirthdayCard(card));
  const releaseAt = $derived(card.releaseAt ?? card.archivePublishedAt);
</script>

{#snippet thumbs(cell: string)}
  {#if showNormal}
    <div class={cell}>
      <CardThumb {card} alt={`${card.prefix} ${thumbLabels.normal}`} />
    </div>
  {/if}
  {#if showTrained}
    <div class={cell}>
      <CardThumb {card} trained alt={`${card.prefix} ${thumbLabels.trained}`} />
    </div>
  {/if}
{/snippet}

{#if view === "grid"}
  <SpoilerCard {releaseAt} {href} {spoilerLabel}>
    <div class="cv-card-media relative" title={card.prefix}>
      <CardSmallImage {card} alt={card.prefix} />
    </div>
    <div class="cv-card-content flex flex-col gap-2" style:padding-bottom="16px">
      <ContentTrans
        original={card.prefix}
        contentKey={`card_prefix:${card.id}`}
        variant="subtitle1"
        reserveSecondLine
      />
      <span class="cv-body2 cv-text-secondary block">{characterName}</span>
    </div>
  </SpoilerCard>
{:else if view === "agenda"}
  <!-- A paper inside the card, so the row carries two elevation-1 shadows. -->
  <SpoilerCard {releaseAt} {href} {spoilerLabel} class="mx-auto md:max-w-[80%]">
    <div class="cv-paper cv-elevation-1 p-[4%] md:p-[2%]">
      <div class="-mt-4 -ml-4 flex w-[calc(100%+16px)] flex-wrap items-center justify-between">
        <div
          class="-mt-2 -ml-2 flex max-w-[calc(41.667%+8px)] basis-[calc(41.667%+8px)] flex-wrap justify-center pt-4 pl-4"
        >
          {@render thumbs("max-w-full basis-full pt-2 pl-2 md:max-w-1/2 md:basis-1/2")}
        </div>
        <div class="max-w-1/2 basis-1/2 pt-4 pl-4 md:max-w-7/12 md:basis-7/12">
          <div class="-mt-2 flex flex-col">
            <div class="pt-2">
              <ContentTrans
                original={card.prefix}
                contentKey={`card_prefix:${card.id}`}
                variant="body1"
              />
            </div>
            <div class="pt-2">
              <span class="cv-body2 cv-text-secondary block">{characterName}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  </SpoilerCard>
{:else}
  <!-- A padded paper inside the card, so comfy cards also show two shadows. -->
  <SpoilerCard {releaseAt} {href} {spoilerLabel}>
    <div class="cv-paper cv-elevation-1 p-3">
      <div class="-ml-2 flex w-[calc(100%+8px)] justify-center">
        {@render thumbs("w-1/3 pl-2")}
      </div>
      <div class="mt-2 flex w-full flex-col gap-1">
        <ContentTrans
          original={card.prefix}
          contentKey={`card_prefix:${card.id}`}
          variant="body1"
          align="center"
          reserveSecondLine
        />
        <span class="cv-body2 cv-text-secondary block text-center">{characterName}</span>
      </div>
    </div>
  </SpoilerCard>
{/if}
