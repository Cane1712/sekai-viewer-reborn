<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { resolve } from "$app/paths";
  import { getGachaBannerAssetURL, getGachaLogoAssetURL } from "#lib/assets/index.js";
  import { BannerListCard, type BannerListCardStatus } from "@platform/ui-shell";
  import { getGachaStatus } from "#lib/domain/gacha-schedule.js";
  import { formatShortDateRange } from "#lib/domain/home-latest.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import type { GachaListItem } from "#lib/server/gacha-list.js";

  const dateTimeFormat = getDateTimeFormatContext();

  let {
    region,
    item,
    currentGachaLabel,
    upcomingGachaLabel,
    permanentLabel,
    spoilerContentLabel,
    uiLocale,
    idLabel
  }: {
    region: SupportedRegion;
    item: GachaListItem;
    currentGachaLabel: string;
    upcomingGachaLabel: string;
    permanentLabel: string;
    spoilerContentLabel: string;
    uiLocale: string;
    idLabel: string;
  } = $props();

  const contentDisplaySettings = getContentDisplaySettings();
  const spoilerRevealAnimationMs = 180;
  let spoilerRevealed = $state(false);
  let spoilerRevealAnimating = $state(false);
  let lastSpoilerIdentity = $state("");
  let spoilerRevealTimeout: ReturnType<typeof setTimeout> | null = null;

  const getStatus = () => getGachaStatus(item.startAt, item.endAt);

  // Ended gachas carry no chip, so the few running or upcoming ones stand out.
  const getStatusChip = (): BannerListCardStatus | null => {
    const status = getStatus();
    if (status === "current") return { label: currentGachaLabel, tone: "current" };
    if (status === "upcoming") return { label: upcomingGachaLabel, tone: "upcoming" };
    return null;
  };

  const getMeta = (): (string | null)[] => [
    formatShortDateRange(item.startAt, item.endAt, uiLocale, dateTimeFormat, permanentLabel)
  ];

  const hasSpoiler = (): boolean => getStatus() === "upcoming";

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

<BannerListCard
  href={resolve("/gacha/[region]/[id]", { region, id: item.id })}
  bannerSrc={getGachaBannerAssetURL(item.id, region)}
  bannerFallbackSrc={item.assetBundleName
    ? getGachaLogoAssetURL(item.assetBundleName, region)
    : undefined}
  status={getStatusChip()}
  title={item.title}
  idText={`${idLabel}${item.id}`}
  meta={getMeta()}
  concealed={isSpoilerPlaceholderVisible()}
  overlay={isSpoilerPlaceholderVisible() ? mosaicOverlay : undefined}
  onclick={handleCardClick}
/>
