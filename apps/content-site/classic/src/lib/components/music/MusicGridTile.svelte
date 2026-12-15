<!-- The jacket box is square so the square jacket is not cropped. -->
<script lang="ts">
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import SpoilerCard from "#classic/components/classic/SpoilerCard.svelte";

  type Props = {
    href: string;
    title: string;
    /** The content key for the translated title (`namespace:id`). */
    contentKey?: string;
    jacketSrc: string | null;
    publishedAt: string | number | null;
    /** The MV types, already translated. */
    categoryLabels: readonly string[];
    spoilerLabel: string;
    /** Set on a region-exclusive song. */
    regionLimitedLabel?: string | null;
  };

  let {
    href,
    title,
    contentKey,
    jacketSrc,
    publishedAt,
    categoryLabels,
    spoilerLabel,
    regionLimitedLabel = null
  }: Props = $props();
</script>

<SpoilerCard releaseAt={publishedAt} {href} {spoilerLabel}>
  <div class="cv-card-media relative overflow-hidden" style:padding-top="100%">
    {#if jacketSrc}
      <img
        src={jacketSrc}
        alt={title}
        class="absolute inset-0 size-full object-cover"
        loading="lazy"
        decoding="async"
      />
    {/if}
  </div>
  <div class="cv-card-content flex flex-col gap-2" style:padding-bottom="16px">
    <ContentTrans original={title} {contentKey} variant="subtitle1" reserveSecondLine />
    <p class="cv-body2 cv-text-secondary m-0">{categoryLabels.join(", ")}</p>
    {#if regionLimitedLabel}
      <span
        ><span class="cv-chip cv-chip--small cv-chip--outlined cv-chip--secondary"
          ><span class="cv-chip__label">{regionLimitedLabel}</span></span
        ></span
      >
    {/if}
  </div>
</SpoilerCard>
