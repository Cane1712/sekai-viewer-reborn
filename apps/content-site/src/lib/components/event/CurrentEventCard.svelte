<script lang="ts">
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { onDestroy } from "svelte";
  import { UnitIconBadge } from "@platform/ui-shell";
  import { ImageRetryController, STATIC_ASSET_RETRY_POLICY } from "@platform/ui-shell/image-retry";
  import type { I18nTranslator } from "@platform/i18n-runtime";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import type { BannerGameCharacter } from "#lib/domain/event-detail.js";
  import { formatCharacterName } from "#lib/domain/character.js";
  import { getCardAttrIconPath } from "#lib/components/card/card-presentation.js";
  import { getDynamicStaticAssetURL } from "#lib/assets/static.js";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import { getEventTypeDisplay } from "#lib/domain/event.js";
  import { formatUnitFallbackLabel } from "#lib/domain/unit-profile.js";
  import {
    getCountdownParts,
    getCurrentEventStageArt,
    getCurrentEventStageMode,
    getCurrentEventTiming,
    type CountdownUnit,
    type CurrentEventPhase
  } from "#lib/domain/current-event-stage.js";
  import { formatDisplayDateTime } from "#lib/time/date-time.js";
  import { getEventTrackerHref } from "#lib/tools-site.js";

  type CurrentEventSummary = {
    id: string;
    title: string;
    eventType: string | null;
    unit: string | null;
    startAt: string | number | null;
    endAt: string | number | null;
    assetBundleName: string | null;
    bonusAttr?: string | null;
    bannerGameCharacter?: BannerGameCharacter | null;
  };

  let {
    region,
    event,
    uiLocale,
    translate,
    unitProfiles,
    labels
  }: {
    region: SupportedRegion;
    event: CurrentEventSummary;
    uiLocale: string;
    translate: I18nTranslator;
    unitProfiles: Record<string, string>;
    /** Home-namespace copy, translated by the page. `elapsed` contains `{percent}`. */
    labels: {
      id: string;
      mixedUnit: string;
      bannerAltSuffix: string;
      eventTracker: string;
      viewEvent: string;
      elapsed: string;
      status: Record<CurrentEventPhase, string>;
    };
  } = $props();

  const STATUS_BADGE_CLASS: Record<CurrentEventPhase, string> = {
    ongoing: "badge-success",
    upcoming: "badge-info",
    ended: ""
  };

  // The page renders this card from a streamed promise, so on the server it shows the
  // pending branch and the card only renders in the browser: no SSR clock to match.
  let nowMs = $state(Date.now());

  const getInitialArt = () => getCurrentEventStageArt(event.assetBundleName, region);
  const backgroundRetry = new ImageRetryController(getInitialArt()?.background ?? "", undefined);
  const logoRetry = new ImageRetryController(getInitialArt()?.logo ?? "", undefined);

  const art = $derived(getCurrentEventStageArt(event.assetBundleName, region));
  const mode = $derived(
    getCurrentEventStageMode(art, backgroundRetry.imageFailed || logoRetry.imageFailed)
  );
  const timing = $derived(getCurrentEventTiming(event.startAt, event.endAt, nowMs));
  const countdownParts = $derived(getCountdownParts(timing.remainingMs));
  const unitLabels = $derived<Record<CountdownUnit, string>>({
    day: translate("shared.time.day"),
    hour: translate("shared.time.hour"),
    minute: translate("shared.time.minute"),
    second: translate("shared.time.second")
  });
  const countdownLabel = $derived(
    timing.phase === "upcoming"
      ? translate("shared.game.countdown.startsIn")
      : translate("shared.game.countdown.endsIn")
  );
  const scheduleLabel = $derived(
    timing.phase === "upcoming"
      ? `${translate("startAt")} ${formatDisplayDateTime(event.startAt, uiLocale)}`
      : `${translate("endAt")} ${formatDisplayDateTime(event.endAt, uiLocale)}`
  );
  const displayUnit = $derived.by(() => {
    const unit = event.unit?.trim().toLowerCase();
    if (!unit) {
      return null;
    }

    return unit === "none" || unit === "-"
      ? labels.mixedUnit
      : (unitProfiles[unit] ?? formatUnitFallbackLabel(unit));
  });
  const bonusAttrIconPath = $derived(getCardAttrIconPath(event.bonusAttr ?? null));
  const bannerCharacterName = $derived(
    event.bannerGameCharacter
      ? formatCharacterName(
          event.bannerGameCharacter.firstName,
          event.bannerGameCharacter.givenName,
          String(event.bannerGameCharacter.id)
        )
      : null
  );
  const displayEventType = $derived(getEventTypeDisplay(event.eventType, translate));
  const eventTrackerHref = $derived(getEventTrackerHref(region, event.id));
  const titleId = $derived(`current-event-${region}-${event.id}`);

  $effect.pre(() => {
    backgroundRetry.setSources(art?.background ?? "", undefined, STATIC_ASSET_RETRY_POLICY);
    logoRetry.setSources(art?.logo ?? "", undefined, STATIC_ASSET_RETRY_POLICY);
  });

  // Restart the clock whenever the schedule changes, e.g. when the card is reused for
  // another region's event; stop it once that event has ended.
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

  onDestroy(() => {
    backgroundRetry.dispose();
    logoRetry.dispose();
  });
</script>

<!-- The current event "stage": event backdrop art behind a start-to-end scrim, content on top. -->
<article
  class="relative isolate overflow-hidden rounded-3xl border border-(--archive-border-subtle) bg-(--archive-surface-default)"
  aria-labelledby={titleId}
>
  {#if mode === "art"}
    <div
      class="pointer-events-none absolute inset-x-0 top-0 -z-10 h-56 md:inset-y-0 md:h-auto"
      aria-hidden="true"
    >
      {#key backgroundRetry.requestKey}
        {@const snapshot = backgroundRetry.requestSnapshot}
        <img
          src={backgroundRetry.requestUrl}
          alt=""
          width="2048"
          height="1261"
          decoding="async"
          class="size-full object-cover object-[60%_22%] md:object-[70%_30%]"
          onload={() => snapshot && backgroundRetry.handleImageLoad(snapshot)}
          onerror={() => snapshot && backgroundRetry.handleImageError(snapshot)}
        />
      {/key}
      <div
        class="absolute inset-0 bg-linear-to-b from-transparent from-50% to-(--archive-surface-default) md:from-(--archive-surface-default) md:from-0% md:via-(--archive-surface-default)/85 md:via-32% md:to-transparent md:to-78% ltr:md:bg-linear-to-r rtl:md:bg-linear-to-l"
      ></div>
      <div
        class="absolute inset-0 hidden bg-linear-to-t from-(--archive-surface-default)/75 to-transparent to-40% md:block"
      ></div>
    </div>
  {/if}

  <div
    class={`flex flex-col gap-3 p-4 md:max-w-140 md:gap-4 md:px-8 md:pt-7 md:pb-6 ${mode === "art" ? "pt-44 md:min-h-100" : ""}`}
  >
    <!-- Without art above it, the row needs end padding to stay clear of the home page's corner "View all" link. -->
    <p
      class={`flex flex-wrap items-center gap-2 text-xs font-bold tracking-wide ${mode === "art" ? "" : "pe-24 md:pe-0"}`}
    >
      <span class={`badge badge-sm badge-soft gap-2 font-bold ${STATUS_BADGE_CLASS[timing.phase]}`}
        ><span class="size-2 rounded-full bg-current" aria-hidden="true"></span>{labels.status[
          timing.phase
        ]}</span
      >
      <span class="font-semibold text-(--archive-text-muted)">
        {#if displayEventType}{displayEventType} ·
        {/if}{labels.id}{event.id}
      </span>
    </p>

    {#if mode === "art"}
      {#key logoRetry.requestKey}
        {@const snapshot = logoRetry.requestSnapshot}
        <img
          src={logoRetry.requestUrl}
          alt=""
          width="600"
          height="300"
          decoding="async"
          class="-ms-2 h-auto w-52 max-w-[78%] drop-shadow-md md:-ms-3 md:w-75"
          onload={() => snapshot && logoRetry.handleImageLoad(snapshot)}
          onerror={() => snapshot && logoRetry.handleImageError(snapshot)}
        />
      {/key}
    {:else if mode === "banner" && art}
      <div
        class="aspect-5/2 w-full max-w-105 overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
      >
        <AssetImage
          src={art.banner}
          alt={`${event.title} ${labels.bannerAltSuffix}`}
          imageClass="size-full object-contain"
          buttonClass="block size-full"
        />
      </div>
    {/if}

    <h3
      id={titleId}
      class="text-2xl/tight font-extrabold tracking-tight text-(--archive-text-strong) md:text-3xl/tight"
    >
      {event.title}
    </h3>

    {#if displayUnit || bonusAttrIconPath || bannerCharacterName}
      <p class="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-(--archive-text-muted)">
        {#if displayUnit}
          <span class="flex items-center gap-2">
            <UnitIconBadge unit={event.unit!} fallbackLabel={displayUnit} variant="sm" />
            <span class="font-semibold text-(--archive-text-strong)">{displayUnit}</span>
          </span>
        {/if}
        {#if bonusAttrIconPath && event.bonusAttr}
          {@const attrLabel = translate(event.bonusAttr)}
          <span class="flex items-center gap-1.5">
            <span class="sr-only">{translate("shared.game.attribute")}:</span>
            <img src={getDynamicStaticAssetURL(bonusAttrIconPath)} alt="" class="size-5" />
            <span>{attrLabel}</span>
          </span>
        {/if}
        {#if bannerCharacterName}
          <span class="min-w-0 truncate">
            <span class="sr-only">{translate("bannerCharacterLabel")}:</span>
            {bannerCharacterName}
          </span>
        {/if}
      </p>
    {/if}

    {#if timing.phase !== "ended"}
      <div class="mt-1 md:mt-auto">
        <p class="mb-2 text-xs text-(--archive-text-muted)">{countdownLabel}</p>
        <!-- No live region: the value changes every second and would be announced each time. -->
        <p
          class="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-3xl/none font-extrabold tracking-tight text-(--archive-text-strong) tabular-nums md:text-[2.5rem]/none"
        >
          {#each countdownParts as part, index (part.unit)}
            <span class="whitespace-nowrap"
              >{index === 0 ? part.value : String(part.value).padStart(2, "0")}
              <span class="text-sm font-semibold tracking-normal text-(--archive-text-muted)"
                >{unitLabels[part.unit]}</span
              >{index < countdownParts.length - 1 ? " " : ""}</span
            >
          {/each}
        </p>
      </div>
    {/if}

    <div class={timing.phase === "ended" ? "md:mt-auto" : ""}>
      {#if timing.phase === "ongoing" && timing.elapsedPercent !== null}
        <div
          class="h-1 overflow-hidden rounded-full bg-(--archive-border-default)"
          aria-hidden="true"
        >
          <div
            class="h-full rounded-full bg-primary"
            style:width={`${timing.elapsedPercent}%`}
          ></div>
        </div>
      {/if}
      <p
        class="mt-2 flex flex-wrap justify-between gap-x-3 gap-y-1 text-xs text-(--archive-text-muted) tabular-nums"
      >
        {#if timing.phase === "ongoing" && timing.elapsedPercent !== null}
          <span>{labels.elapsed.replace("{percent}", String(timing.elapsedPercent))}</span>
        {/if}
        <span>{scheduleLabel}</span>
      </p>
    </div>

    <div class="mt-1 flex flex-wrap gap-3">
      <a
        href={resolve("/event/[region]/[id]", { region, id: event.id })}
        class="btn btn-primary min-h-11 flex-1 gap-2 px-5 md:flex-none"
      >
        {labels.viewEvent}
        <Icon icon="mdi:arrow-right" class="size-4 rtl:-scale-x-100" aria-hidden="true" />
      </a>
      {#if eventTrackerHref}
        <a
          href={eventTrackerHref}
          target="_blank"
          rel="noopener noreferrer"
          class="btn min-h-11 flex-1 gap-2 border-(--archive-border-default) bg-(--archive-surface-raised)/85 px-5 text-(--archive-text-default) shadow-none md:flex-none"
        >
          {labels.eventTracker}
          <Icon icon="mdi:open-in-new" class="size-4" aria-hidden="true" />
        </a>
      {/if}
    </div>
  </div>
</article>
