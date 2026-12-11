<script lang="ts">
  import { PUBLIC_SUPPORT_PAGE_URL } from "$app/env/public";
  import Icon from "@iconify/svelte";
  import { UnitIconBadge } from "@platform/ui-shell";
  import { onMount } from "svelte";
  import type { PageData } from "./$types";
  import type { RegionCurrentEvent } from "./+page.server";
  import { createI18nTranslator, getLocalI18nMessages } from "#lib/i18n/runtime.js";
  import { trackerSupportedRegions, type TrackerSupportedRegion } from "#lib/regions.js";
  import { getEventBannerAssetURL } from "#lib/event-assets.js";
  import { getTrackerCountdown } from "#lib/tracker-countdown.js";
  import EventBanner from "#lib/components/EventBanner.svelte";
  import { formatDateTime, getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";

  const dateTimeFormat = getDateTimeFormatContext();

  type AvailableEvent = Extract<RegionCurrentEvent, { status: "available" }>;

  let { data }: { data: PageData } = $props();
  const supportPageUrl = PUBLIC_SUPPORT_PAGE_URL?.trim();
  const fallbackMessages = getLocalI18nMessages(["common", "tracker"]);
  let messages = $state(fallbackMessages);
  let events = $state<RegionCurrentEvent[] | null>(null);
  let now = $state(Date.now());
  const translate = $derived(createI18nTranslator(data.uiLocale, messages));

  const tools = [
    {
      id: "tracker",
      href: "/tracker/jp",
      icon: "mdi:chart-line",
      nameKey: "shared.shell.eventTracker",
      descriptionKey: "home.tool.tracker.description",
      featureKeys: [
        "home.tool.tracker.feature.live",
        "home.tool.tracker.feature.goal",
        "home.tool.tracker.feature.history"
      ]
    },
    {
      id: "recommender",
      href: "/music-recommender",
      icon: "mdi:playlist-music-outline",
      nameKey: "shared.shell.musicRecommender",
      descriptionKey: "home.tool.recommender.description",
      featureKeys: [
        "home.tool.recommender.feature.solo",
        "home.tool.recommender.feature.auto",
        "home.tool.recommender.feature.plan"
      ]
    }
  ] as const;

  const regionName = (region: TrackerSupportedRegion): string => translate(`region.${region}`);
  const isEventsLoading = $derived(events === null);
  const unitLabel = (unit: string): string =>
    unit.replaceAll("_", " ").replace(/\b\w/g, (character) => character.toUpperCase());
  const formatCountdown = (event: AvailableEvent["event"]): string => {
    const countdown = getTrackerCountdown({
      startAt: event.startAt,
      aggregateAt: event.aggregateAt,
      closedAt: event.closedAt,
      now
    });
    if (!countdown) return translate("home.countdownEnded");
    const values = countdown.values;
    const time = `${values.days}${translate("home.timeUnit.day")} ${String(values.hours).padStart(2, "0")}${translate("home.timeUnit.hour")} ${String(values.minutes).padStart(2, "0")}${translate("home.timeUnit.minute")} ${String(values.seconds).padStart(2, "0")}${translate("home.timeUnit.second")}`;
    return countdown.mode === "ends"
      ? `${translate("home.countdownEndsIn")} ${time}`
      : `${translate("home.countdownStartsIn")} ${time}`;
  };
  const bannerUrl = (result: AvailableEvent): string | null =>
    !result.event.assetBundleName
      ? null
      : getEventBannerAssetURL(result.event.assetBundleName, result.region);

  const formatDate = (value: string | number | null): string => {
    if (value === null) return translate("home.dateUnavailable");
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? translate("home.dateUnavailable")
      : formatDateTime(date, data.uiLocale, dateTimeFormat, {
          dateStyle: "medium",
          timeStyle: "short",
          timeZone: "UTC"
        });
  };

  $effect(() => {
    void Promise.resolve(data.i18nMessages).then((next) => {
      messages = { ...fallbackMessages, ...next };
    });
  });
  onMount(() => {
    const clock = window.setInterval(() => (now = Date.now()), 1_000);
    return () => window.clearInterval(clock);
  });
  $effect(() => {
    let cancelled = false;
    events = null;
    // Streamed promises arrive as pending Promises on initial load but are
    // awaited to plain arrays on client-side navigations; Promise.resolve
    // handles both shapes.
    const streamedEvents = Promise.resolve(data.events as unknown as Promise<RegionCurrentEvent[]>);
    void streamedEvents.then(
      (next) => {
        if (!cancelled) events = next;
      },
      () => {
        if (!cancelled) {
          events = trackerSupportedRegions.map((region) => ({
            region,
            status: "failed",
            event: null
          }));
        }
      }
    );
    return () => (cancelled = true);
  });
</script>

<svelte:head><title>Sekai Tools</title></svelte:head>

<div class="grid min-w-0 gap-10 pt-2 pb-8">
  <header class="flex flex-wrap items-end justify-between gap-4">
    <div class="min-w-0">
      <h1 class="text-3xl font-extrabold tracking-tight">{translate("home.title")}</h1>
      <p class="mt-1 text-(--archive-text-muted)">{translate("home.description")}</p>
    </div>
    {#if supportPageUrl}
      <a class="btn btn-ghost min-h-11" href={supportPageUrl}>
        <Icon icon="mdi:hand-heart" class="size-5" aria-hidden="true" />
        {translate("shared.action.supportProject")}
      </a>
    {/if}
  </header>

  <section
    class="grid gap-4"
    aria-labelledby="home-events-title"
    role={isEventsLoading ? "status" : undefined}
    aria-live={isEventsLoading ? "polite" : undefined}
    aria-busy={isEventsLoading}
  >
    <div class="flex flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 id="home-events-title" class="text-xl font-bold">
        {translate("home.liveEyebrow")}
      </h2>
      <p class="text-sm text-(--archive-text-muted)">{translate("home.regionsTitle")}</p>
    </div>
    <ul class="home-event-grid grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {#if isEventsLoading}
        {#each trackerSupportedRegions as region (region)}
          <li class="home-event-card tools-panel rounded-box" aria-hidden="true">
            <span class="home-event-banner skeleton rounded-none"></span>
            <span class="grid content-start gap-2 p-3">
              <span class="skeleton h-4 w-12"></span>
              <span class="skeleton h-5 w-4/5"></span>
              <span class="skeleton h-4 w-3/5"></span>
              <span class="skeleton h-4 w-2/3"></span>
            </span>
          </li>
        {/each}
        <li class="sr-only">{translate("home.eventsLoading")}</li>
      {:else}
        {#each events as result (result.region)}
          <li class="min-w-0">
            {#if result.status === "available"}
              {@const source = bannerUrl(result)}
              <a
                class="home-event-card home-event-link tools-panel rounded-box"
                href={`/tracker/${result.region}`}
                aria-labelledby={`home-event-${result.region}-region home-event-${result.region}-name`}
              >
                <span class="home-event-banner tools-inset">
                  <EventBanner src={source} />
                </span>
                <div class="grid min-w-0 content-start gap-1 p-3">
                  <span class="flex min-w-0 items-center gap-2">
                    <span
                      id={`home-event-${result.region}-region`}
                      class="text-xs font-extrabold tracking-wider text-primary uppercase"
                      >{regionName(result.region)}</span
                    >
                    {#if result.event.unit}
                      <UnitIconBadge
                        unit={result.event.unit}
                        fallbackLabel={unitLabel(result.event.unit)}
                        variant="sm"
                      />
                    {/if}
                    <span class="ms-auto text-xs text-(--archive-text-muted) tabular-nums"
                      >#{result.event.id}</span
                    >
                  </span>
                  <h3
                    id={`home-event-${result.region}-name`}
                    class="truncate font-bold"
                    title={result.event.name}
                  >
                    {result.event.name}
                  </h3>
                  <span class="text-xs text-(--archive-text-muted) tabular-nums">
                    {formatDate(result.event.startAt)} — {formatDate(
                      result.event.aggregateAt ?? result.event.closedAt
                    )}
                  </span>
                  <span class="mt-1 text-sm font-bold tabular-nums" aria-live="off"
                    >{formatCountdown(result.event)}</span
                  >
                </div>
              </a>
            {:else}
              <article
                class="home-event-card tools-panel rounded-box"
                aria-labelledby={`home-event-${result.region}-name`}
              >
                <span class="home-event-banner tools-inset"><EventBanner src={null} /></span>
                <div class="grid min-w-0 content-start gap-1 p-3">
                  <span class="text-xs font-extrabold tracking-wider text-primary uppercase"
                    >{regionName(result.region)}</span
                  >
                  <h3 id={`home-event-${result.region}-name`} class="font-bold">
                    {translate(result.status === "unavailable" ? "home.noEvent" : "home.failed")}
                  </h3>
                  <p class="text-xs text-(--archive-text-muted)">
                    {translate(
                      result.status === "unavailable"
                        ? "home.noEventDescription"
                        : "home.failedDescription"
                    )}
                  </p>
                  {#if result.status === "failed"}
                    <a
                      class="btn btn-ghost btn-sm min-h-11 justify-self-start px-2 text-primary"
                      href={`/tracker/${result.region}`}
                    >
                      {translate("home.openRegionalTracker")}
                      <span class="rtl:-scale-x-100" aria-hidden="true">→</span>
                    </a>
                  {/if}
                </div>
              </article>
            {/if}
          </li>
        {/each}
      {/if}
    </ul>
  </section>

  <section class="grid gap-4" aria-labelledby="home-tools-title">
    <h2 id="home-tools-title" class="text-xl font-bold">{translate("home.toolsTitle")}</h2>
    <ul class="grid gap-4 lg:grid-cols-2">
      {#each tools as tool (tool.id)}
        <li class="home-tool-card tools-panel rounded-box">
          <span
            class="grid size-12 place-items-center rounded-box bg-primary/15 text-primary"
            aria-hidden="true"
          >
            <Icon icon={tool.icon} class="size-6" />
          </span>
          <div class="min-w-0">
            <h3 id={`home-tool-${tool.id}-name`} class="text-lg font-bold">
              {translate(tool.nameKey)}
            </h3>
            <p class="mt-0.5 text-sm text-(--archive-text-muted)">
              {translate(tool.descriptionKey)}
            </p>
            <ul class="mt-3 flex flex-wrap gap-1.5" aria-label={translate("home.toolFeatures")}>
              {#each tool.featureKeys as featureKey (featureKey)}
                <li class="badge badge-soft">{translate(featureKey)}</li>
              {/each}
            </ul>
          </div>
          <a
            class="home-tool-open btn btn-primary min-h-11"
            href={tool.href}
            aria-label={translate("home.openToolLabel").replace("{tool}", translate(tool.nameKey))}
          >
            {translate("home.openTool")}
            <span class="rtl:-scale-x-100" aria-hidden="true">→</span>
          </a>
        </li>
      {/each}
    </ul>
  </section>
</div>

<style>
  .home-event-card {
    display: grid;
    height: 100%;
    overflow: hidden;
    color: inherit;
    text-decoration: none;
  }

  /* The banner keeps the game's 488×208 ratio, so it is never cropped or stretched. */
  .home-event-banner {
    position: relative;
    display: block;
    aspect-ratio: 488 / 208;
    width: 100%;
    overflow: hidden;
    border: 0;
  }

  .home-tool-card {
    display: grid;
    grid-template-columns: 3rem minmax(0, 1fr) auto;
    gap: 1rem;
    align-items: center;
    height: 100%;
    padding: 1.25rem;
  }

  /* Phones: the banner sits beside the text instead of above it. */
  @media (max-width: 39.999rem) {
    .home-event-card {
      grid-template-columns: 8.25rem minmax(0, 1fr);
      align-items: center;
    }

    .home-tool-card {
      grid-template-columns: 3rem minmax(0, 1fr);
    }

    .home-tool-open {
      grid-column: 1 / -1;
    }
  }

  @media (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) {
    .home-event-link {
      transition:
        border-color 180ms ease,
        transform 180ms ease;
    }

    .home-event-link:hover,
    .home-event-link:focus-visible {
      border-color: color-mix(in oklab, var(--color-primary) 34%, var(--archive-border-subtle));
      transform: translateY(-2px);
    }
  }
</style>
