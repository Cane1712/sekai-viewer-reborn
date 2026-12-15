<script lang="ts">
  import { resolve } from "$app/paths";
  import { Accordion, Countdown } from "@platform/ui-classic";
  import { characterNameText, pageContentTransText } from "#classic/content-translation.svelte.js";
  import type { I18nTranslator } from "@platform/i18n-runtime";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import type { BannerGameCharacter } from "#lib/domain/event-detail.js";
  import { getEventBannerAssetURL } from "#lib/assets/index.js";
  import { getCurrentEventTiming } from "#lib/domain/current-event-stage.js";
  import { toTimestampMs } from "#lib/time/date-time.js";
  import { getEventTrackerHref } from "#lib/tools-site.js";
  import DetailRow from "#classic/components/classic/DetailRow.svelte";
  import GridOut from "#classic/components/classic/GridOut.svelte";
  import StatusChip from "#classic/components/classic/StatusChip.svelte";
  import TimeRow from "#classic/components/classic/TimeRow.svelte";
  import {
    attributeIconURL,
    characterIconURL,
    unitLogoURL
  } from "#classic/components/classic/filter-icons.js";

  type CurrentEventSummary = {
    id: string;
    title: string;
    endAt: string | number | null;
    assetBundleName: string | null;
    eventType?: string | null;
    unit?: string | null;
    startAt?: string | number | null;
    bonusAttr?: string | null;
    bannerGameCharacter?: BannerGameCharacter | null;
  };

  let {
    region,
    event,
    t,
    unitProfiles = {},
    uiLocale,
    message = null,
    loading = false,
    headingId = "current-event-title",
    extraLabels = {
      status: { upcoming: "Upcoming", ongoing: "Ongoing", ended: "Ended" },
      elapsed: "{percent}% elapsed",
      details: "Event details"
    }
  }: {
    region: SupportedRegion;
    event: CurrentEventSummary | null;
    t: I18nTranslator;
    /** Unit names by unit id, from the home loader. */
    unitProfiles?: Record<string, string>;
    uiLocale?: string;
    /** Shown instead of the banner when there is no event (no event running, or an error). */
    message?: string | null;
    loading?: boolean;
    headingId?: string;
    /** Home-namespace copy for the status, progress and details; `elapsed` contains `{percent}`. */
    extraLabels?: {
      status: { upcoming: string; ongoing: string; ended: string };
      elapsed: string;
      details: string;
    };
  } = $props();

  const bannerSrc = $derived(
    event?.assetBundleName ? getEventBannerAssetURL(event.assetBundleName, region) : null
  );
  const endAt = $derived(event ? toTimestampMs(event.endAt) : null);
  const trackerHref = $derived(event ? getEventTrackerHref(region, event.id) : null);

  // The elapsed share needs the visitor's clock: null in the server render, then refreshed every
  // minute after mount while the event runs.
  let nowMs = $state<number | null>(null);
  $effect(() => {
    nowMs = Date.now();
    const timer = setInterval(() => (nowMs = Date.now()), 60_000);
    return () => clearInterval(timer);
  });
  const timing = $derived(
    event && nowMs !== null
      ? getCurrentEventTiming(event.startAt ?? null, event.endAt, nowMs)
      : null
  );
  const elapsedPercent = $derived(
    timing?.phase === "ongoing" ? (timing.elapsedPercent ?? null) : null
  );

  const unitName = $derived.by(() => {
    const unit = event?.unit?.trim().toLowerCase();
    if (!unit || unit === "-") return null;
    if (unit === "none") return t("shared.game.mixedUnit");
    return unitProfiles[unit] ?? unit;
  });
  const bannerName = $derived(
    event?.bannerGameCharacter && event.bannerGameCharacter.id > 0
      ? [event.bannerGameCharacter.firstName, event.bannerGameCharacter.givenName]
          .filter(Boolean)
          .join(" ") || String(event.bannerGameCharacter.id)
      : null
  );
  const hasDetails = $derived(
    Boolean(
      event &&
      (event.eventType || unitName || bannerName || event.bonusAttr || event.startAt != null)
    )
  );
</script>

<section aria-labelledby={headingId}>
  <h2 id={headingId} class="cv-page-header">{t("homePage.ongoingEvent")}</h2>
  <div class="cv-container-content">
    <div class="flex flex-col items-center gap-4">
      {#if loading}
        <div
          class="cv-skeleton cv-skeleton--rectangular h-[100px] w-[250px]"
          role="status"
          aria-label={t("gameNewsTable.loading")}
        ></div>
      {:else if event}
        {#if bannerSrc}
          <a
            class="block w-full sm:w-7/12"
            href={resolve("/(classic)/event/[region]/[id]", { region, id: String(event.id) })}
          >
            <img
              class="block h-auto w-full"
              src={bannerSrc}
              alt={`${pageContentTransText(`event_name:${event.id}`, event.title)} ${t("homePage.eventBannerAlt")}`}
              width="1000"
              height="400"
            />
          </a>
        {:else}
          <a
            class="cv-link cv-h6"
            href={resolve("/(classic)/event/[region]/[id]", { region, id: String(event.id) })}
            >{pageContentTransText(`event_name:${event.id}`, event.title)}</a
          >
        {/if}
        {#if endAt !== null}
          <Countdown
            to={endAt}
            ariaLabel={t("countdown.label")}
            labels={{
              day: t("countdown.day"),
              hour: t("countdown.hour"),
              minute: t("countdown.minute"),
              second: t("countdown.second")
            }}
          >
            <p class="cv-h4">{t("homePage.eventEnded")}</p>
          </Countdown>
        {/if}
        <div class="flex w-full flex-col gap-2 sm:w-7/12" data-testid="current-event-extra">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <StatusChip
              startAt={event.startAt ?? null}
              endAt={event.endAt}
              labels={{
                upcoming: extraLabels.status.upcoming,
                ongoing: extraLabels.status.ongoing,
                ended: extraLabels.status.ended
              }}
            />
            {#if elapsedPercent !== null}
              <span class="cv-caption cv-text-secondary tabular-nums"
                >{extraLabels.elapsed.replace("{percent}", String(elapsedPercent))}</span
              >
            {/if}
          </div>
          {#if elapsedPercent !== null}
            <div
              class="cv-linear-progress"
              role="progressbar"
              aria-label={extraLabels.elapsed.replace("{percent}", String(elapsedPercent))}
              aria-valuemin="0"
              aria-valuemax="100"
              aria-valuenow={elapsedPercent}
            >
              <div class="cv-linear-progress__bar" style:width="{elapsedPercent}%"></div>
            </div>
          {/if}
          {#if trackerHref}
            <a
              class="cv-button cv-button--outlined cv-button--small cv-link-plain self-center"
              href={trackerHref}
              data-sveltekit-preload-data="false"
              data-sveltekit-reload>{t("event.detail.eventTracker")}</a
            >
          {/if}
          {#if hasDetails}
            <Accordion title={extraLabels.details} headingLevel={3}>
              <GridOut>
                {#if event.eventType}
                  <DetailRow
                    label={t("event.detail.type")}
                    value={t(`event.type.${event.eventType}`)}
                  />
                {/if}
                {#if unitName && event.unit}
                  {@const unitLogo = event.unit === "none" ? null : unitLogoURL(event.unit)}
                  <DetailRow label={t("classic.field.unit")}>
                    {#if unitLogo}
                      <img src={unitLogo} alt={unitName} class="ms-auto max-h-10" />
                    {:else}
                      {unitName}
                    {/if}
                  </DetailRow>
                {/if}
                {#if bannerName && event.bannerGameCharacter}
                  {@const icon = characterIconURL(event.bannerGameCharacter.id)}
                  <DetailRow label={t("bannerCharacterLabel")}>
                    <a
                      class="cv-link-plain inline-flex items-center gap-2"
                      href={resolve("/(classic)/character/[region]/[id]", {
                        region,
                        id: String(event.bannerGameCharacter.id)
                      })}
                    >
                      {#if icon}<img src={icon} alt="" class="max-h-8" />{/if}
                      <span class="cv-body1"
                        >{characterNameText(event.bannerGameCharacter.id, bannerName)}</span
                      >
                    </a>
                  </DetailRow>
                {/if}
                {#if event.bonusAttr}
                  {@const attrIcon = attributeIconURL(event.bonusAttr)}
                  <DetailRow label={t("classic.field.attribute")}>
                    <span class="inline-flex items-center gap-1">
                      {#if attrIcon}<img src={attrIcon} alt="" class="size-6" />{/if}
                      {t(event.bonusAttr)}
                    </span>
                  </DetailRow>
                {/if}
                {#if event.startAt != null}
                  <TimeRow label={t("startAt")} value={event.startAt} locale={uiLocale} />
                {/if}
                {#if event.endAt != null}
                  <TimeRow
                    label={t("endAt")}
                    value={event.endAt}
                    locale={uiLocale}
                    divider={false}
                  />
                {/if}
              </GridOut>
            </Accordion>
          {/if}
        </div>
      {:else if message}
        <p class="cv-body1 cv-text-secondary">{message}</p>
      {/if}
    </div>
  </div>
</section>
