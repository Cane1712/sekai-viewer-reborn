<!-- The logo box is 2:1, the 600x300 logo's own shape, so it has no empty band. -->
<script lang="ts">
  import StatusChip, { type StatusChipLabels } from "#classic/components/classic/StatusChip.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import DateTimeText from "#classic/components/classic/DateTimeText.svelte";
  import SpoilerCard from "#classic/components/classic/SpoilerCard.svelte";

  type Props = {
    name: string;
    /** The content key for the translated name (`event_name:<id>`). */
    contentKey?: string;
    href: string;
    logoSrc: string | null;
    typeLabel: string;
    startAt: number | null;
    aggregateAt: number | null;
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
    typeLabel,
    startAt,
    aggregateAt,
    spoilerLabel,
    locale,
    statusLabels
  }: Props = $props();
</script>

<SpoilerCard releaseAt={startAt} {href} {spoilerLabel}>
  <div class="cv-card-media relative overflow-hidden" style:padding-top="50%">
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
  <div class="cv-card-content flex flex-col gap-2" style:padding-bottom="16px">
    <ContentTrans original={name} {contentKey} variant="subtitle1" reserveSecondLine />
    <div>
      <p class="cv-body2 cv-text-secondary m-0">{typeLabel}</p>
      <p class="cv-body2 cv-text-secondary m-0">
        <DateTimeText value={startAt} {locale} /> ~
      </p>
      <p class="cv-body2 cv-text-secondary m-0"><DateTimeText value={aggregateAt} {locale} /></p>
    </div>
    {#if statusLabels}
      <StatusChip {startAt} endAt={aggregateAt} labels={statusLabels} />
    {/if}
  </div>
</SpoilerCard>
