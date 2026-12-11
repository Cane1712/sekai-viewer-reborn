<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { resolve } from "$app/paths";
  import { getVirtualLiveBannerAssetURL } from "#lib/assets/index.js";
  import { BannerListCard, type BannerListCardStatus } from "@platform/ui-shell";
  import { formatShortDateRange } from "#lib/domain/home-latest.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import {
    getVirtualLiveBannerBundle,
    type VirtualLiveListItem
  } from "#lib/domain/virtual-live.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import { toTimestampMs } from "#lib/time/date-time.js";

  const dateTimeFormat = getDateTimeFormatContext();

  let {
    region,
    item,
    uiLocale,
    spoilerContentLabel,
    ongoingLabel,
    upcomingLabel,
    permanentLabel,
    typeLabel,
    idLabel
  }: {
    region: SupportedRegion;
    item: VirtualLiveListItem;
    uiLocale: string;
    spoilerContentLabel: string;
    ongoingLabel: string;
    upcomingLabel: string;
    permanentLabel: string;
    typeLabel: string;
    idLabel: string;
  } = $props();

  const contentDisplaySettings = getContentDisplaySettings();
  const bannerBundle = $derived(getVirtualLiveBannerBundle(item));
  const spoilerRevealAnimationMs = 180;
  let spoilerRevealed = $state(false);
  let spoilerRevealAnimating = $state(false);
  let lastIdentity = $state("");
  let revealTimeout: ReturnType<typeof setTimeout> | null = null;

  // Ended lives carry no chip, so the few running or upcoming ones stand out.
  const getStatus = (): BannerListCardStatus | null => {
    if (item.status === "ongoing") return { label: ongoingLabel, tone: "current" };
    if (item.status === "upcoming") return { label: upcomingLabel, tone: "upcoming" };
    return null;
  };

  // The live type goes last, so a narrow card truncates it before the period.
  const getMeta = (): (string | null)[] => [
    formatShortDateRange(item.startAt, item.endAt, uiLocale, dateTimeFormat, permanentLabel),
    typeLabel
  ];

  const isSpoiler = (): boolean => {
    const startAt = toTimestampMs(item.startAt);
    return startAt !== null && startAt > Date.now();
  };
  const isMosaicked = (): boolean =>
    isSpoiler() && contentDisplaySettings.mosaickedSpoilerContent && !spoilerRevealed;
  const showPlaceholder = (): boolean =>
    isSpoiler() &&
    contentDisplaySettings.mosaickedSpoilerContent &&
    (!spoilerRevealed || spoilerRevealAnimating);
  const clearRevealTimeout = (): void => {
    if (revealTimeout !== null) clearTimeout(revealTimeout);
    revealTimeout = null;
  };

  $effect(() => {
    const identity = `${region}:${item.id}`;
    if (identity === lastIdentity) return;
    clearRevealTimeout();
    lastIdentity = identity;
    spoilerRevealed = false;
    spoilerRevealAnimating = false;
    return clearRevealTimeout;
  });

  const handleClick = (event: MouseEvent): void => {
    if (!isMosaicked()) return;
    event.preventDefault();
    spoilerRevealAnimating = true;
    clearRevealTimeout();
    revealTimeout = setTimeout(() => {
      spoilerRevealed = true;
      spoilerRevealAnimating = false;
      revealTimeout = null;
    }, spoilerRevealAnimationMs);
  };
</script>

{#snippet mosaicOverlay()}
  <div
    class={`event-list-spoiler-mosaic-overlay flex size-full flex-col items-center justify-center gap-3 px-6 text-center backdrop-blur-2xl transition-opacity duration-180 ease-out ${spoilerRevealAnimating ? "opacity-0" : "opacity-100"}`}
  >
    <div
      class="flex size-9 items-center justify-center rounded-full border-2 border-error/70 text-2xl font-black text-error"
    >
      !
    </div>
    <span class="text-sm font-semibold tracking-[0.12em] text-error">{spoilerContentLabel}</span>
  </div>
{/snippet}

<!-- Virtual Live banners are 792×240, so the banner keeps that 33:10 ratio. -->
<BannerListCard
  href={resolve("/virtual-live/[region]/[id]", { region, id: item.id })}
  bannerSrc={bannerBundle ? getVirtualLiveBannerAssetURL(bannerBundle, region) : null}
  bannerClass="aspect-33/10"
  status={getStatus()}
  title={item.name ?? `${idLabel}${item.id}`}
  idText={`${idLabel}${item.id}`}
  meta={getMeta()}
  concealed={showPlaceholder()}
  overlay={showPlaceholder() ? mosaicOverlay : undefined}
  onclick={handleClick}
/>
