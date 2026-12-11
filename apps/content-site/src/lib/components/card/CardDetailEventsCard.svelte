<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { resolve } from "$app/paths";
  import { getEventBannerAssetURL } from "#lib/assets/index.js";
  import type { CardRelatedEvent } from "#lib/domain/card-detail.js";
  import { getEventTypeDisplay } from "#lib/domain/event.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import { formatDisplayDateTime, toTimestampMs } from "#lib/time/date-time.js";
  import Icon from "@iconify/svelte";
  import type { I18nTranslator } from "@platform/i18n-runtime";

  const dateTimeFormat = getDateTimeFormatContext();

  let {
    events,
    region,
    uiLocale,
    translate,
    title,
    emptyLabel,
    bonusLabel,
    storyLabel
  }: {
    events: CardRelatedEvent[];
    region: SupportedRegion;
    uiLocale: string;
    translate: I18nTranslator;
    title: string;
    emptyLabel: string;
    bonusLabel: string;
    storyLabel: string;
  } = $props();

  const formatEventDateTime = (value: string | number | null): string => {
    const timestampMs = toTimestampMs(value);
    return formatDisplayDateTime(timestampMs ?? value, uiLocale, dateTimeFormat);
  };
  const getEventTimeRange = (event: CardRelatedEvent): string => {
    const endAt = event.aggregateAt ?? event.closedAt;
    if (event.startAt === null && endAt === null) {
      return "--";
    }

    if (event.startAt === null || endAt === null) {
      return formatEventDateTime(event.startAt ?? endAt);
    }

    return `${formatEventDateTime(event.startAt)} - ${formatEventDateTime(endAt)}`;
  };
  const formatBonusRate = (value: number): string =>
    `${value.toLocaleString(uiLocale || undefined)}%`;
  const getBonusRateRangeLabel = (event: CardRelatedEvent): string | null => {
    if (event.finalBonusRateMin !== null && event.finalBonusRateMax !== null) {
      const minLabel = formatBonusRate(event.finalBonusRateMin);
      const maxLabel = formatBonusRate(event.finalBonusRateMax);
      return event.finalBonusRateMin === event.finalBonusRateMax
        ? minLabel
        : `${minLabel}-${maxLabel}`;
    }

    return event.bonusRate !== null && event.bonusRate > 0
      ? formatBonusRate(event.bonusRate)
      : null;
  };
</script>

<article class="card content-card-shell shadow-sm">
  <div class="card-body gap-4 p-3 sm:p-5">
    <h2
      class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"
    >
      <Icon icon="mdi:calendar-star-outline" class="size-4" aria-hidden="true" />
      <span>{title}</span>
    </h2>

    {#if events.length > 0}
      <div class="grid gap-3">
        {#each events as event (event.id)}
          <a
            href={resolve("/event/[region]/[id]", { region, id: event.id })}
            class="content-card-inset group grid gap-3 overflow-hidden rounded-xl p-3 transition-[border-color,background-color,transform] duration-180 ease-out hover-lift hover:border-primary/35 hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            <div
              class="relative flex w-full aspect-5/2 max-h-32 items-center justify-center overflow-hidden rounded-xl xl:aspect-3/1"
            >
              {#if event.assetBundleName}
                <AssetImage
                  src={getEventBannerAssetURL(event.assetBundleName, region)}
                  alt={event.title}
                  imageClass="h-full w-full object-contain transition-[filter] duration-180 ease-out group-hover:brightness-105"
                  buttonClass="block h-full w-full overflow-hidden"
                  loadMode="visible"
                />
              {:else}
                <div
                  class="flex size-full items-center justify-center px-4 text-center text-sm font-medium opacity-70"
                >
                  {event.title}
                </div>
              {/if}
            </div>

            <div class="min-w-0">
              <div class="mb-2 flex flex-wrap items-center gap-2">
                <span
                  class="badge border-none bg-base-100/94 text-xs font-semibold text-base-content shadow-sm"
                >
                  #{event.id}
                </span>
                {#if getEventTypeDisplay(event.eventType, translate)}
                  <span
                    class="badge border-none bg-base-100/94 text-xs font-semibold text-base-content shadow-sm"
                  >
                    {getEventTypeDisplay(event.eventType, translate)}
                  </span>
                {/if}
              </div>
              <h3 class="line-clamp-2 text-sm/snug font-semibold">{event.title}</h3>
              <p class="mt-2 text-xs opacity-70">{getEventTimeRange(event)}</p>
              <div class="mt-2 flex flex-wrap items-center gap-2">
                {#if getBonusRateRangeLabel(event)}
                  <span
                    class="badge badge-outline border-primary/25 bg-primary/10 text-xs font-semibold text-primary"
                  >
                    {bonusLabel}
                    {getBonusRateRangeLabel(event)}
                  </span>
                {/if}
                {#if event.isDisplayCardStory}
                  <span
                    class="badge badge-outline border-secondary/25 bg-secondary/10 text-xs font-semibold text-secondary"
                  >
                    {storyLabel}
                  </span>
                {/if}
              </div>
            </div>
          </a>
        {/each}
      </div>
    {:else}
      <div class="alert">{emptyLabel}</div>
    {/if}
  </div>
</article>
