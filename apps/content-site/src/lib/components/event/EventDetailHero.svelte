<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import DetailHeroStage from "#lib/components/shared/DetailHeroStage.svelte";
  import {
    getCountdownParts,
    getCurrentEventStageArt,
    getCurrentEventTiming,
    type CountdownUnit,
    type CurrentEventPhase
  } from "#lib/domain/current-event-stage.js";
  import type { EventDetail } from "#lib/domain/event-detail.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { formatDisplayDateTime, toTimestampMs } from "#lib/time/date-time.js";
  import {
    STAGE_BANNER_CLASS,
    STAGE_CONTENT_CLASS,
    STAGE_CONTENT_MEDIA_CLASS,
    STAGE_TITLE_CLASS
  } from "#lib/styles/stage-card.js";

  const dateTimeFormat = getDateTimeFormatContext();

  let {
    event,
    region,
    uiLocale,
    labels,
    gallery = null
  }: {
    event: EventDetail;
    region: SupportedRegion;
    uiLocale: string;
    /** The gallery button; omitted when the event has no images. */
    gallery?: { label: string; onclick: () => void } | null;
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
    formatDisplayDateTime(toTimestampMs(value) ?? value, uiLocale, dateTimeFormat);
  const period = $derived(`${formatDate(event.startAt)} – ${formatDate(event.endAt)}`);
  const titleId = $derived(`event-hero-${region}-${event.id}`);

  // The event background behind the text with the logo on top. A failed logo is left out;
  // when the background finally fails, the home banner sits beside the text instead.
  const art = $derived(getCurrentEventStageArt(event.assetBundleName, region));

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

{#snippet details()}
  {#if showStatus}
    <span
      class={`badge badge-sm w-fit gap-1.5 font-bold ${STATUS_BADGE_CLASS[timing.phase]}`}
      data-testid="event-detail-status"
      ><span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>{labels.status[
        timing.phase
      ]}</span
    >
  {/if}
  <h1 id={titleId} class={STAGE_TITLE_CLASS} data-i18n-keep>
    {event.title}
  </h1>
  <p class="text-sm text-(--archive-text-muted) tabular-nums">{period}</p>

  {#if timing.phase !== "ended"}
    <div class="mt-2 md:mt-auto" data-testid="event-detail-countdown">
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
{/snippet}

<DetailHeroStage
  {titleId}
  testId="event-detail-hero"
  art={art
    ? {
        backdrop: art.background,
        logo: art.logo,
        width: 2048,
        height: 1261,
        positionClass: "object-[60%_22%] md:object-[70%_30%]"
      }
    : null}
  {gallery}
  contentClass={art ? STAGE_CONTENT_MEDIA_CLASS : STAGE_CONTENT_CLASS}
>
  {#snippet children(showArt)}
    {#if !showArt && art}
      <div class={STAGE_BANNER_CLASS}>
        <AssetImage
          src={art.banner}
          fallbackSrc={art.logo}
          alt=""
          imageClass="size-full object-contain"
          buttonClass="block size-full"
        />
      </div>
      <div class="flex min-w-0 flex-col gap-2">
        {@render details()}
      </div>
    {:else}
      {@render details()}
    {/if}
  {/snippet}
</DetailHeroStage>
