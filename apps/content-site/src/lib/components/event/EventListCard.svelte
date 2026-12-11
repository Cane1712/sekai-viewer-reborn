<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { resolve } from "$app/paths";
  import type { I18nTranslator } from "@platform/i18n-runtime";
  import {
    BannerListCard,
    resolveUnitIconUrl,
    UnitIconBadge,
    type BannerListCardStatus
  } from "@platform/ui-shell";
  import { getEventBannerAssetURL, getEventLogoAssetURL } from "#lib/assets/index.js";
  import { getCurrentEventTiming } from "#lib/domain/current-event-stage.js";
  import { getEventTypeDisplay } from "#lib/domain/event.js";
  import { formatShortDateRange } from "#lib/domain/home-latest.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import type { EventListItem } from "#lib/server/event-list.js";

  const dateTimeFormat = getDateTimeFormatContext();

  let {
    region,
    item,
    currentEventLabel,
    upcomingEventLabel,
    spoilerContentLabel,
    uiLocale,
    translate,
    idLabel,
    unitLabel = null
  }: {
    region: SupportedRegion;
    item: EventListItem;
    currentEventLabel: string;
    upcomingEventLabel: string;
    spoilerContentLabel: string;
    uiLocale: string;
    translate: I18nTranslator;
    idLabel: string;
    /** The unit's display name; it names the otherwise decorative unit icon. */
    unitLabel?: string | null;
  } = $props();

  const contentDisplaySettings = getContentDisplaySettings();
  const spoilerRevealAnimationMs = 180;
  let spoilerRevealed = $state(false);
  let spoilerRevealAnimating = $state(false);
  let lastSpoilerIdentity = $state("");
  let spoilerRevealTimeout: ReturnType<typeof setTimeout> | null = null;

  const getPhase = () => getCurrentEventTiming(item.startAt, item.endAt, Date.now()).phase;

  // Ended events carry no chip, so the few running or upcoming ones stand out.
  const getStatus = (): BannerListCardStatus | null => {
    const phase = getPhase();
    if (phase === "ongoing") return { label: currentEventLabel, tone: "current" };
    if (phase === "upcoming") return { label: upcomingEventLabel, tone: "upcoming" };
    return null;
  };

  // The event type goes last, so a narrow card truncates it before the period.
  const getMeta = (): (string | null)[] => [
    formatShortDateRange(item.startAt, item.endAt, uiLocale, dateTimeFormat, ""),
    getEventTypeDisplay(item.eventType, translate)
  ];

  const hasSpoiler = (): boolean => getPhase() === "upcoming";

  const isSpoilerContentMosaicked = (): boolean =>
    hasSpoiler() && contentDisplaySettings.mosaickedSpoilerContent && !spoilerRevealed;

  const isSpoilerPlaceholderVisible = (): boolean =>
    hasSpoiler() &&
    contentDisplaySettings.mosaickedSpoilerContent &&
    (!spoilerRevealed || spoilerRevealAnimating);

  const clearSpoilerRevealTimeout = (): void => {
    if (spoilerRevealTimeout === null) {
      return;
    }

    clearTimeout(spoilerRevealTimeout);
    spoilerRevealTimeout = null;
  };

  $effect(() => {
    const nextSpoilerIdentity = `${region}:${item.id}`;
    if (lastSpoilerIdentity === nextSpoilerIdentity) {
      return;
    }

    clearSpoilerRevealTimeout();
    lastSpoilerIdentity = nextSpoilerIdentity;
    spoilerRevealed = false;
    spoilerRevealAnimating = false;

    return clearSpoilerRevealTimeout;
  });

  const handleCardClick = (event: MouseEvent): void => {
    if (!isSpoilerContentMosaicked()) {
      return;
    }

    event.preventDefault();
    spoilerRevealAnimating = true;
    clearSpoilerRevealTimeout();
    spoilerRevealTimeout = setTimeout(() => {
      spoilerRevealed = true;
      spoilerRevealAnimating = false;
      spoilerRevealTimeout = null;
    }, spoilerRevealAnimationMs);
  };
</script>

{#snippet mosaicOverlay()}
  <div
    class={`event-list-spoiler-mosaic-overlay flex size-full flex-col items-center justify-center gap-3 px-6 text-center backdrop-blur-2xl transition-opacity duration-180 ease-out ${spoilerRevealAnimating ? "opacity-0" : "opacity-100"}`}
  >
    <div
      class="flex size-9 items-center justify-center rounded-full border-2 border-error/70 text-2xl/none font-black text-error"
    >
      !
    </div>
    <span class="text-sm font-semibold tracking-[0.12em] text-error">{spoilerContentLabel}</span>
  </div>
{/snippet}

{#snippet unitBadge()}
  <UnitIconBadge unit={item.unit ?? ""} variant="sm" />
  {#if unitLabel}<span class="sr-only">{unitLabel}</span>{/if}
{/snippet}

<BannerListCard
  href={resolve("/event/[region]/[id]", { region, id: item.id })}
  bannerSrc={item.assetBundleName ? getEventBannerAssetURL(item.assetBundleName, region) : null}
  bannerFallbackSrc={item.assetBundleName
    ? getEventLogoAssetURL(item.assetBundleName, region)
    : undefined}
  status={getStatus()}
  title={item.title}
  idText={`${idLabel}${item.id}`}
  meta={getMeta()}
  concealed={isSpoilerPlaceholderVisible()}
  trailing={resolveUnitIconUrl(item.unit) ? unitBadge : undefined}
  overlay={isSpoilerPlaceholderVisible() ? mosaicOverlay : undefined}
  onclick={handleCardClick}
/>
