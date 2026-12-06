<script lang="ts">
  import { getGachaBannerAssetURL, getGachaLogoAssetURL } from "#lib/assets/index.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import { getCountdownParts, type CountdownUnit } from "#lib/domain/current-event-stage.js";
  import type { GachaDetail } from "#lib/domain/gacha-detail.js";
  import {
    formatGachaPeriod,
    getGachaTiming,
    type GachaStatus
  } from "#lib/domain/gacha-schedule.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";

  let {
    gacha,
    gachaId,
    region,
    uiLocale,
    labels
  }: {
    gacha: GachaDetail;
    gachaId: string;
    region: SupportedRegion;
    uiLocale: string;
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
    formatGachaPeriod(gacha.startAt, gacha.endAt, uiLocale, labels.permanent)
  );
  const title = $derived(gacha.name ?? labels.fallbackTitle);
  const titleId = $derived(`gacha-hero-${region}-${gachaId}`);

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

<section
  class="card content-card-shell overflow-hidden shadow-sm"
  aria-labelledby={titleId}
  data-testid="gacha-detail-hero"
>
  <div
    class="grid gap-4 p-3 sm:p-5 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-center lg:gap-6"
  >
    <!-- The banner is a small bitmap, so it keeps its own size instead of being stretched into a backdrop. -->
    <div
      class="aspect-488/208 w-full max-w-122 overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
    >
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
      {#if timing.status}
        <span
          class={`badge badge-sm w-fit gap-1.5 font-bold ${STATUS_BADGE_CLASS[timing.status]}`}
          data-testid="gacha-detail-status"
          ><span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>{labels.status[
            timing.status
          ]}</span
        >
      {/if}
      <h1
        id={titleId}
        class="text-2xl/tight font-extrabold tracking-tight text-(--archive-text-strong) md:text-3xl/tight"
      >
        {title}
      </h1>
      <p class="text-sm text-(--archive-text-muted) tabular-nums">
        {period}
      </p>

      {#if timing.showCountdown}
        <div class="mt-2" data-testid="gacha-detail-countdown">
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
    </div>
  </div>
</section>
