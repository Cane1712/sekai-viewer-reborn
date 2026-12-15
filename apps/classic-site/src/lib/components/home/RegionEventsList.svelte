<!-- The rows arrive as a streamed promise and are not needed for first paint. -->
<script lang="ts">
  import { resolve } from "$app/paths";
  import { onMount } from "svelte";
  import { formatDateTime, getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import type { RegionCurrentEvent } from "#tools/routes/+page.server.js";
  import EventBanner from "#tools/lib/components/EventBanner.svelte";
  import { getEventBannerAssetURL } from "#tools/lib/event-assets.js";
  import { trackerSupportedRegions, type TrackerSupportedRegion } from "#tools/lib/regions.js";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { formatRegionCountdown } from "#classic/region-events.js";

  type Props = {
    events: Promise<readonly RegionCurrentEvent[]> | readonly RegionCurrentEvent[] | undefined;
    /** The region whose row is marked as the current page's. */
    currentRegion?: string;
    /** False stops the clock, for a list inside a closed Accordion. */
    ticking?: boolean;
  };

  let { events, currentRegion, ticking = true }: Props = $props();

  const text = getClassicText();
  const t = $derived(text.t);
  const dateTimeFormat = getDateTimeFormatContext();

  let rows = $state<readonly RegionCurrentEvent[] | null>(null);
  let now = $state(Date.now());
  // The server renders dates in UTC so the HTML is the same for every visitor; after hydration
  // they switch to the visitor's zone, which is what the countdown beside them counts in.
  let mounted = $state(false);

  $effect(() => {
    const source = events;
    let cancelled = false;
    rows = null;
    if (!source) return;
    void Promise.resolve(source).then(
      (next) => {
        if (!cancelled) rows = next;
      },
      () => {
        if (!cancelled) {
          rows = trackerSupportedRegions.map((region) => ({
            region,
            status: "failed" as const,
            event: null
          }));
        }
      }
    );
    return () => (cancelled = true);
  });

  onMount(() => {
    mounted = true;
    const clock = window.setInterval(() => {
      if (ticking) now = Date.now();
    }, 1_000);
    return () => window.clearInterval(clock);
  });

  const countdownLabels = $derived({
    endsIn: t("home.countdownEndsIn"),
    startsIn: t("home.countdownStartsIn"),
    ended: t("home.countdownEnded"),
    day: t("home.timeUnit.day"),
    hour: t("home.timeUnit.hour"),
    minute: t("home.timeUnit.minute"),
    second: t("home.timeUnit.second")
  });

  const regionName = (region: TrackerSupportedRegion): string => t(`region.${region}`);

  const formatDate = (value: string | number | null): string => {
    if (value === null) return t("home.dateUnavailable");
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? t("home.dateUnavailable")
      : formatDateTime(date, text.locale, dateTimeFormat, {
          dateStyle: "medium",
          timeStyle: "short",
          ...(mounted ? {} : { timeZone: "UTC" })
        });
  };
</script>

{#if rows === null}
  <div class="flex flex-col gap-2" role="status" aria-live="polite">
    <span class="sr-only">{t("home.eventsLoading")}</span>
    {#each trackerSupportedRegions as region (region)}
      <span class="cv-skeleton cv-skeleton--rectangular block h-14" aria-hidden="true"></span>
    {/each}
  </div>
{:else}
  <ul class="cv-list cv-list--plain region-events-list">
    {#each rows as row (row.region)}
      <li
        class="cv-list-item cv-list-item--divider region-events-row"
        aria-current={row.region === currentRegion ? "true" : undefined}
      >
        <span class="region-events-banner">
          <EventBanner
            src={row.status === "available" && row.event.assetBundleName
              ? getEventBannerAssetURL(row.event.assetBundleName, row.region)
              : null}
          />
        </span>
        <div class="min-w-0">
          <p class="cv-overline cv-color-primary">
            {regionName(row.region)}{#if row.status === "available"}
              <span class="cv-text-secondary">{` · #${row.event.id}`}</span>{/if}
          </p>
          {#if row.status === "available"}
            <ContentTrans
              as="p"
              variant="subtitle2"
              original={row.event.name}
              contentKey={`event_name:${row.event.id}`}
            />
            <p class="cv-caption cv-text-secondary">
              {formatDate(row.event.startAt)} – {formatDate(
                row.event.aggregateAt ?? row.event.closedAt
              )}
            </p>
            <p class="cv-body2 cv-bold tabular-nums">
              {formatRegionCountdown(row.event, now, countdownLabels)}
            </p>
          {:else}
            <p class="cv-subtitle2">
              {t(row.status === "unavailable" ? "home.noEvent" : "home.failed")}
            </p>
            <p class="cv-caption cv-text-secondary">
              {t(
                row.status === "unavailable" ? "home.noEventDescription" : "home.failedDescription"
              )}
            </p>
          {/if}
        </div>
        <a
          class="cv-button cv-button--outlined cv-button--small"
          href={resolve("/(classic)/tracker/[region]", { region: row.region })}
          aria-label={`${t("home.openRegionalTracker")}: ${regionName(row.region)}`}
          >{t("home.openRegionalTracker")}</a
        >
      </li>
    {/each}
  </ul>
{/if}

<style>
  .region-events-list {
    padding: 0;
  }
  .region-events-row {
    display: grid;
    grid-template-columns: 120px minmax(0, 1fr) auto;
    align-items: center;
    gap: 12px;
    padding-inline: 0;
  }
  .region-events-row[aria-current="true"] {
    background: var(--cv-action-selected);
  }
  .region-events-banner {
    display: block;
    aspect-ratio: 488 / 208;
    overflow: hidden;
    border-radius: var(--cv-radius);
    background: var(--cv-action-hover);
  }
  .region-events-row .cv-overline {
    line-height: 1.66;
  }
  /* Phones: the banner beside the text, the button on its own line below. */
  @media (max-width: 599.95px) {
    .region-events-row {
      grid-template-columns: 96px minmax(0, 1fr);
      align-items: start;
    }
    .region-events-row > a {
      grid-column: 1 / -1;
      justify-self: start;
    }
  }
</style>
