<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import {
    getGachaBackgroundAssetURL,
    getGachaBackgroundFallbackAssetURL,
    getGachaBannerAssetURL,
    getGachaLogoAssetURL
  } from "#lib/assets/index.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import DetailHeroStage, {
    type DetailHeroStageArt
  } from "#lib/components/shared/DetailHeroStage.svelte";
  import { getCountdownParts, type CountdownUnit } from "#lib/domain/current-event-stage.js";
  import type { GachaDetail } from "#lib/domain/gacha-detail.js";
  import {
    formatGachaPeriod,
    getGachaTiming,
    type GachaStatus
  } from "#lib/domain/gacha-schedule.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import {
    STAGE_BANNER_CLASS,
    STAGE_CONTENT_MEDIA_CLASS,
    STAGE_TITLE_CLASS
  } from "#lib/styles/stage-card.js";

  const dateTimeFormat = getDateTimeFormatContext();

  let {
    gacha,
    gachaId,
    region,
    uiLocale,
    labels,
    gallery = null
  }: {
    gacha: GachaDetail;
    gachaId: string;
    region: SupportedRegion;
    uiLocale: string;
    /** The gallery button. */
    gallery?: { label: string; onclick: () => void } | null;
    labels: {
      fallbackTitle: string;
      status: Record<GachaStatus, string>;
      permanent: string;
      endsIn: string;
      startsIn: string;
      timeUnits: Record<CountdownUnit, string>;
    };
  } = $props();

  const STATUS_BADGE_CLASS: Record<GachaStatus, string> = {
    current: "badge-success",
    upcoming: "badge-info",
    ended:
      "border-(--archive-border-subtle) bg-(--archive-surface-overlay) text-(--archive-text-default)"
  };

  // The page renders this from a streamed promise, so it only renders in the browser.
  let nowMs = $state(Date.now());

  // Chip and countdown come from the same timing, so they always agree.
  const timing = $derived(getGachaTiming(gacha.startAt, gacha.endAt, nowMs));
  const countdownParts = $derived(getCountdownParts(timing.remainingMs));
  const period = $derived(
    formatGachaPeriod(gacha.startAt, gacha.endAt, uiLocale, dateTimeFormat, labels.permanent)
  );
  const title = $derived(gacha.name ?? labels.fallbackTitle);
  const titleId = $derived(`gacha-hero-${region}-${gachaId}`);

  // The gacha background behind the text with the logo on top; without an asset bundle, or
  // once the background or logo finally fails, the home banner beside the text instead.
  const art = $derived.by<DetailHeroStageArt | null>(() => {
    const backdrop = getGachaBackgroundAssetURL(gacha.assetBundleName, gachaId, region);
    if (!backdrop || !gacha.assetBundleName) return null;
    return {
      backdrop,
      backdropFallback: getGachaBackgroundFallbackAssetURL(gacha.assetBundleName, gachaId, region),
      logo: getGachaLogoAssetURL(gacha.assetBundleName, region),
      positionClass: "object-[60%_22%] md:object-[70%_30%]"
    };
  });

  // Tick only while a countdown is on screen; a running permanent gacha shows none.
  $effect(() => {
    const { startAt, endAt } = gacha;
    const isCounting = (timestampMs: number): boolean =>
      getGachaTiming(startAt, endAt, timestampMs).showCountdown;
    const startedAt = Date.now();
    nowMs = startedAt;
    if (!isCounting(startedAt)) {
      return;
    }

    const timer = setInterval(() => {
      const timestampMs = Date.now();
      nowMs = timestampMs;
      if (!isCounting(timestampMs)) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  });
</script>

{#snippet details()}
  {#if timing.status}
    <span
      class={`badge badge-sm w-fit gap-1.5 font-bold ${STATUS_BADGE_CLASS[timing.status]}`}
      data-testid="gacha-detail-status"
      ><span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>{labels.status[
        timing.status
      ]}</span
    >
  {/if}
  <h1 id={titleId} class={STAGE_TITLE_CLASS} data-i18n-keep>
    {title}
  </h1>
  <p class="text-sm text-(--archive-text-muted) tabular-nums">
    {period}
  </p>

  {#if timing.showCountdown}
    <div class="mt-2 md:mt-auto" data-testid="gacha-detail-countdown">
      <p class="mb-1.5 text-xs text-(--archive-text-muted)">
        {timing.status === "upcoming" ? labels.startsIn : labels.endsIn}
      </p>
      <!-- No live region: the value changes every second and would be announced each time. -->
      <p
        class="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-2xl/none font-extrabold tracking-tight text-(--archive-text-strong) tabular-nums md:text-3xl/none"
      >
        {#each countdownParts as part, index (part.unit)}
          <span class="whitespace-nowrap"
            >{index === 0 ? part.value : String(part.value).padStart(2, "0")}
            <span class="text-sm font-semibold tracking-normal text-(--archive-text-muted)"
              >{labels.timeUnits[part.unit]}</span
            ></span
          >
        {/each}
      </p>
    </div>
  {/if}
{/snippet}

<DetailHeroStage
  {titleId}
  testId="gacha-detail-hero"
  {art}
  {gallery}
  contentClass={STAGE_CONTENT_MEDIA_CLASS}
>
  {#snippet children(showArt)}
    {#if showArt}
      {@render details()}
    {:else}
      <div class={STAGE_BANNER_CLASS}>
        <AssetImage
          src={getGachaBannerAssetURL(gachaId, region)}
          fallbackSrc={gacha.assetBundleName
            ? getGachaLogoAssetURL(gacha.assetBundleName, region)
            : undefined}
          alt=""
          imageClass="size-full object-contain"
          buttonClass="block size-full"
        />
      </div>
      <div class="flex min-w-0 flex-col gap-2">
        {@render details()}
      </div>
    {/if}
  {/snippet}
</DetailHeroStage>
