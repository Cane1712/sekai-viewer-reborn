<!-- The logo box has the 560x256 logo's own shape, so it has no empty band. -->
<script lang="ts">
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import DateTimeText from "#classic/components/classic/DateTimeText.svelte";
  import SpoilerCard from "#classic/components/classic/SpoilerCard.svelte";
  import StatusChip, { type StatusChipLabels } from "#classic/components/classic/StatusChip.svelte";

  type Props = {
    name: string;
    /** The content key for the translated name (`gacha_name:<id>`). */
    contentKey?: string;
    href: string;
    logoSrc: string | null;
    startAt: number | null;
    endAt: number | null;
    spoilerLabel: string;
    locale?: string;
    /** The status chip (upcoming, ongoing, ended); left out without it. */
    statusLabels?: StatusChipLabels;
  };

  let {
    name,
    contentKey,
    href,
    logoSrc,
    startAt,
    endAt,
    spoilerLabel,
    locale,
    statusLabels
  }: Props = $props();
</script>

<SpoilerCard releaseAt={startAt} {href} {spoilerLabel}>
  <div class="cv-card-media relative overflow-hidden" style:padding-top="45.71%">
    {#if logoSrc}
      <img
        src={logoSrc}
        alt={name}
        class="absolute inset-0 size-full object-contain"
        loading="lazy"
        decoding="async"
      />
    {/if}
  </div>
  <div class="cv-card-content" style:padding-bottom="16px">
    <ContentTrans
      original={name}
      {contentKey}
      variant="subtitle1"
      class="cv-no-wrap max-w-[260px]"
      reserveSecondLine
    />
    <p class="cv-body2 cv-text-secondary m-0"><DateTimeText value={startAt} {locale} /> ~</p>
    <p class="cv-body2 cv-text-secondary m-0"><DateTimeText value={endAt} {locale} /></p>
    {#if statusLabels}
      <div class="mt-1"><StatusChip {startAt} {endAt} labels={statusLabels} /></div>
    {/if}
  </div>
</SpoilerCard>
