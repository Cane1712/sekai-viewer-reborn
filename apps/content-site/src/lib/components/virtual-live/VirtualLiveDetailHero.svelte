<script lang="ts">
  import { getVirtualLiveBannerAssetURL } from "#lib/assets/index.js";
  import MysekaiInfoRow from "#lib/components/mysekai/MysekaiInfoRow.svelte";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import {
    getCurrentEventTiming,
    type CurrentEventPhase
  } from "#lib/domain/current-event-stage.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { getVirtualLiveBannerBundle, type VirtualLiveDetail } from "#lib/domain/virtual-live.js";
  import { formatDisplayDateTime, toTimestampMs } from "#lib/time/date-time.js";
  import {
    DETAIL_PRIMARY_TAG_CHIP_CLASS,
    DETAIL_TAG_CHIP_CLASS
  } from "#lib/styles/mysekai-detail.js";
  import { ImagePreviewDialog } from "@platform/ui-shell";

  let {
    live,
    region,
    uiLocale,
    nowMs,
    typeLabel,
    t
  }: {
    live: VirtualLiveDetail;
    region: SupportedRegion;
    uiLocale: string;
    /** The page clock; the page renders from a streamed promise, so only in the browser. */
    nowMs: number;
    typeLabel: string;
    t: (key: string, fallback?: string) => string;
  } = $props();

  const STATUS_LABEL_KEY: Record<CurrentEventPhase, string> = {
    ongoing: "virtualLiveStatus.ongoing",
    upcoming: "virtualLiveStatus.upcoming",
    ended: "virtualLiveStatus.ended"
  };
  const STATUS_BADGE_CLASS: Record<CurrentEventPhase, string> = {
    ongoing: "badge-success",
    upcoming: "badge-info",
    ended:
      "border-(--archive-border-subtle) bg-(--archive-surface-overlay) text-(--archive-text-default)"
  };
  const previewFormatOptions = ["webp", "png"];

  let previewOpen = $state(false);
  const titleId = $props.id();
  const bannerBundle = $derived(getVirtualLiveBannerBundle(live));
  const bannerSrc = $derived(
    bannerBundle ? getVirtualLiveBannerAssetURL(bannerBundle, region) : null
  );
  const bannerAlt = $derived(`${live.name ?? live.id} ${t("virtualLiveBannerAltSuffix")}`);
  const phase = $derived(getCurrentEventTiming(live.startAt, live.endAt, nowMs).phase);
  // Without an end date "ended" only means "not upcoming", so no chip claims it.
  const showStatus = $derived(phase !== "ended" || toTimestampMs(live.endAt) !== null);
  const formatDate = (value: string | number | null): string =>
    formatDisplayDateTime(toTimestampMs(value) ?? value, uiLocale);

  // Another live or region reuses this component, so a preview left open closes.
  $effect(() => {
    void bannerSrc;
    previewOpen = false;
  });
</script>

<section
  class="card content-card-shell overflow-hidden shadow-sm"
  aria-labelledby={titleId}
  data-testid="virtual-live-detail-hero"
>
  <div
    class="grid gap-4 p-3 sm:p-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-center lg:gap-6"
  >
    <!-- Banners are 792×240 bitmaps, so the frame keeps that 33:10 ratio and never enlarges them. -->
    <div
      class="aspect-33/10 w-full max-w-198 overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
    >
      {#if bannerSrc}
        <AssetImage
          src={bannerSrc}
          alt={bannerAlt}
          fallbackLabel={t("imageUnavailable")}
          imageClass="size-full object-contain"
          buttonClass="block size-full overflow-hidden rounded-xl"
          interactive={true}
          onclick={() => {
            previewOpen = true;
          }}
        />
        <ImagePreviewDialog
          bind:open={previewOpen}
          src={bannerSrc}
          alt={bannerAlt}
          closeLabel={t("shared.action.close")}
          formatOptions={previewFormatOptions}
          dialogImageClass="h-auto max-h-[88vh] w-auto max-w-full object-contain rounded-2xl"
        />
      {:else}
        <div
          class="flex size-full items-center justify-center px-6 text-center text-sm text-(--archive-text-muted)"
        >
          {t("imageUnavailable")}
        </div>
      {/if}
    </div>

    <div class="flex min-w-0 flex-col gap-3">
      <div class="flex flex-wrap gap-1.5">
        <span class={DETAIL_PRIMARY_TAG_CHIP_CLASS}>{typeLabel}</span>
        {#if showStatus}
          <span
            class={`badge badge-sm gap-1.5 font-bold ${STATUS_BADGE_CLASS[phase]}`}
            data-testid="virtual-live-detail-status"
            ><span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>{t(
              STATUS_LABEL_KEY[phase]
            )}</span
          >
        {/if}
        <span class={DETAIL_TAG_CHIP_CLASS}>{`${t("idLabel")}${live.id}`}</span>
      </div>
      <h1
        id={titleId}
        class="text-2xl/tight font-extrabold tracking-tight wrap-break-word text-(--archive-text-strong) md:text-3xl/tight"
      >
        {live.name ?? `${t("pageTitle.virtualLivePrefix")} ${live.id}`}
      </h1>
      <dl class="grid grid-cols-2 gap-2.5 sm:grid-cols-3" data-testid="virtual-live-detail-facts">
        <MysekaiInfoRow label={t("startAt")}>
          <span class="tabular-nums">{formatDate(live.startAt)}</span>
        </MysekaiInfoRow>
        <MysekaiInfoRow label={t("endAt")}>
          <span class="tabular-nums">{formatDate(live.endAt)}</span>
        </MysekaiInfoRow>
        {#if live.waitingRoom && (live.waitingRoom.startAt !== null || live.waitingRoom.endAt !== null)}
          <!-- The period is long, so on phones it takes the full row. -->
          <MysekaiInfoRow label={t("virtualLiveWaitingRoomTitle")} class="col-span-2 sm:col-span-1">
            <span class="tabular-nums"
              >{formatDate(live.waitingRoom.startAt)} – {formatDate(live.waitingRoom.endAt)}</span
            >
          </MysekaiInfoRow>
        {/if}
      </dl>
    </div>
  </div>
</section>
