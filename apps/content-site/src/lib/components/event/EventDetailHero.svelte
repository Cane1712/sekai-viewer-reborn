<script lang="ts">
  import { getEventBannerAssetURL, getEventLogoAssetURL } from "#lib/assets/index.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import {
    getCountdownParts,
    getCurrentEventTiming,
    type CountdownUnit,
    type CurrentEventPhase
  } from "#lib/domain/current-event-stage.js";
  import type { EventDetail } from "#lib/domain/event-detail.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { formatDisplayDateTime, toTimestampMs } from "#lib/time/date-time.js";

  let {
    event,
    region,
    uiLocale,
    labels
  }: {
    event: EventDetail;
    region: SupportedRegion;
    uiLocale: string;
    labels: {
      status: Record<CurrentEventPhase, string>;
      endsIn: string;
      startsIn: string;
      timeUnits: Record<CountdownUnit, string>;
    };
  } = $props();

  const STATUS_BADGE_CLASS: Record<CurrentEventPhase, string> = {
    ongoing: "badge-success",
    upcoming: "badge-info",
    ended:
      "border-(--archive-border-subtle) bg-(--archive-surface-overlay) text-(--archive-text-default)"
  };

  // The page renders this from a streamed promise, so it only renders in the browser.
  let nowMs = $state(Date.now());

  // Chip and countdown come from the same timing, so they always agree.
  const timing = $derived(getCurrentEventTiming(event.startAt, event.endAt, nowMs));
  const countdownParts = $derived(getCountdownParts(timing.remainingMs));
  // Without an end date "ended" only means "not upcoming", so no chip claims it.
  const showStatus = $derived(timing.phase !== "ended" || toTimestampMs(event.endAt) !== null);
  const formatDate = (value: string | number | null): string =>
    formatDisplayDateTime(toTimestampMs(value) ?? value, uiLocale);
  const period = $derived(`${formatDate(event.startAt)} – ${formatDate(event.endAt)}`);
  const titleId = $derived(`event-hero-${region}-${event.id}`);

  // Tick only while a countdown is on screen; it stops once the event has ended.
  $effect(() => {
    const { startAt, endAt } = event;
    const hasEnded = (timestampMs: number): boolean =>
      getCurrentEventTiming(startAt, endAt, timestampMs).phase === "ended";
    const startedAt = Date.now();
    nowMs = startedAt;
    if (hasEnded(startedAt)) {
      return;
    }

    const timer = setInterval(() => {
      const timestampMs = Date.now();
      nowMs = timestampMs;
      if (hasEnded(timestampMs)) {
        clearInterval(timer);
      }
    }, 1000);
    return () => clearInterval(timer);
  });
</script>

<section
  class="card content-card-shell overflow-hidden shadow-sm"
  aria-labelledby={titleId}
  data-testid="event-detail-hero"
>
  <div
    class={`grid gap-4 p-3 sm:p-5 ${event.assetBundleName ? "lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)] lg:items-center lg:gap-6" : ""}`}
  >
    {#if event.assetBundleName}
      <!-- The banner is a small bitmap, so it keeps its own size instead of being stretched into a backdrop. -->
      <div
        class="aspect-488/208 w-full max-w-122 overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
      >
        <AssetImage
          src={getEventBannerAssetURL(event.assetBundleName, region)}
          fallbackSrc={getEventLogoAssetURL(event.assetBundleName, region)}
          alt=""
          imageClass="size-full object-contain"
          buttonClass="block size-full"
        />
      </div>
    {/if}

    <div class="flex min-w-0 flex-col gap-2">
      {#if showStatus}
        <span
          class={`badge badge-sm w-fit gap-1.5 font-bold ${STATUS_BADGE_CLASS[timing.phase]}`}
          data-testid="event-detail-status"
          ><span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>{labels.status[
            timing.phase
          ]}</span
        >
      {/if}
      <h1
        id={titleId}
        class="text-2xl/tight font-extrabold tracking-tight text-(--archive-text-strong) md:text-3xl/tight"
      >
        {event.title}
      </h1>
      <p class="text-sm text-(--archive-text-muted) tabular-nums">{period}</p>

      {#if timing.phase !== "ended"}
        <div class="mt-2" data-testid="event-detail-countdown">
          <p class="mb-1.5 text-xs text-(--archive-text-muted)">
            {timing.phase === "upcoming" ? labels.startsIn : labels.endsIn}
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
