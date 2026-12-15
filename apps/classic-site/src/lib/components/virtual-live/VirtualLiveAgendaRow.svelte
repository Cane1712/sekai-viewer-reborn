<script lang="ts">
  import StatusChip, { type StatusChipLabels } from "#classic/components/classic/StatusChip.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import DateTimeText from "#classic/components/classic/DateTimeText.svelte";
  import SpoilerCard from "#classic/components/classic/SpoilerCard.svelte";

  type Props = {
    name: string;
    /** The content key for the translated name (`namespace:id`). */
    contentKey?: string;
    href: string;
    bannerSrc: string | null;
    typeLabel: string;
    startAt: string | number | null;
    endAt: string | number | null;
    spoilerLabel: string;
    locale?: string;
    /** The status chip (upcoming, ongoing, ended); left out without it. */
    statusLabels?: StatusChipLabels;
  };

  let {
    name,
    contentKey,
    href,
    bannerSrc,
    typeLabel,
    startAt,
    endAt,
    spoilerLabel,
    locale,
    statusLabels
  }: Props = $props();
</script>

<SpoilerCard
  releaseAt={startAt}
  {href}
  {spoilerLabel}
  class="mx-auto rounded-none bg-transparent bg-none shadow-none md:max-w-[80%]"
>
  <div class="cv-paper cv-elevation-1 p-[4%] md:p-[2%]">
    <div class="grid grid-cols-12 items-center gap-4">
      <div class="col-span-12 md:col-span-4">
        {#if bannerSrc}
          <!-- The banners are 792x240: the size attributes reserve the row before it loads. -->
          <img
            src={bannerSrc}
            alt={name}
            width="792"
            height="240"
            class="block h-auto w-full"
            loading="lazy"
            decoding="async"
          />
        {:else}
          <div class="cv-card-media" style:padding-top="30.3%"></div>
        {/if}
      </div>
      <div class="col-span-12 flex flex-col md:col-span-8">
        <ContentTrans original={name} {contentKey} variant="subtitle1" />
        <p class="cv-body2 cv-text-secondary m-0">{typeLabel}</p>
        <p class="cv-body2 cv-text-secondary m-0 flex flex-wrap gap-x-2">
          <span><DateTimeText value={startAt} {locale} /></span>
          <span>~</span>
          <span><DateTimeText value={endAt} {locale} /></span>
        </p>
        {#if statusLabels}
          <div class="mt-1"><StatusChip {startAt} {endAt} labels={statusLabels} /></div>
        {/if}
      </div>
    </div>
  </div>
</SpoilerCard>
