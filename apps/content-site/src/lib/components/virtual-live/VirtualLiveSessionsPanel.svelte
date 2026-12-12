<script lang="ts">
  import {
    getDateTimeFormatContext,
    getDateTimeFormatter
  } from "@platform/ui-shell/date-time-format";
  import { untrack } from "svelte";
  import Icon from "@iconify/svelte";
  import MysekaiDetailSection from "#lib/components/mysekai/MysekaiDetailSection.svelte";
  import type { VirtualLiveSchedule } from "#lib/domain/virtual-live.js";
  import {
    getDurationParts,
    getRelativeTimeParts,
    getVisibleSessionDays,
    limitSessionDays,
    shouldCollapseEndedSessions,
    summarizeVirtualLiveSessions,
    type VirtualLiveSession,
    type VirtualLiveSessionState
  } from "#lib/domain/virtual-live-sessions.js";
  import { createI18nFormatter } from "#lib/i18n/formatter.js";
  import { normalizeUiLocale } from "#lib/i18n/region.js";
  import { formatDisplayDateTime } from "#lib/time/date-time.js";

  const dateTimeFormat = getDateTimeFormatContext();

  let {
    schedules,
    nowMs,
    uiLocale,
    t
  }: {
    schedules: VirtualLiveSchedule[];
    /** The page clock; the page renders from a streamed promise, so only in the browser. */
    nowMs: number;
    uiLocale: string;
    t: (key: string, fallback?: string) => string;
  } = $props();

  const STATE_LABEL_KEY: Record<VirtualLiveSessionState, string> = {
    now: "virtualLiveStatus.ongoing",
    upcoming: "virtualLiveStatus.upcoming",
    ended: "virtualLiveStatus.ended"
  };
  // Ended chips sink into the panel, the running one takes the success colour, and
  // upcoming ones are outlined; the sr-only state names each one without colour.
  const STATE_CHIP_CLASS: Record<VirtualLiveSessionState, string> = {
    ended: "border-transparent bg-(--archive-surface-sunken) text-(--archive-text-muted)",
    now: "border-transparent bg-success font-bold text-success-content",
    upcoming: "border-(--archive-border-default) text-(--archive-text-default)"
  };
  const LEGEND_STATES: VirtualLiveSessionState[] = ["now", "upcoming", "ended"];

  const listId = $props.id();
  const locale = $derived(normalizeUiLocale(uiLocale));
  const tf = $derived(createI18nFormatter(uiLocale, t));
  const timeFormatter = $derived(
    getDateTimeFormatter(locale, dateTimeFormat, { hour: "2-digit", minute: "2-digit" })
  );
  const dayFormatter = $derived(
    getDateTimeFormatter(locale, dateTimeFormat, { month: "2-digit", day: "2-digit" })
  );
  const weekdayFormatter = $derived(
    getDateTimeFormatter(locale, dateTimeFormat, { weekday: "short" })
  );
  const relativeFormatter = $derived(new Intl.RelativeTimeFormat(locale, { numeric: "auto" }));

  const summary = $derived(summarizeVirtualLiveSessions(schedules, nowMs));
  // Decided once, when the panel opens: clock ticks only move chips between states.
  const collapseEndedAtStart = untrack(() => shouldCollapseEndedSessions(summary));
  let showEndedChoice = $state<boolean | null>(null);
  // Once every session has ended, hiding ended ones would empty the list, so they show.
  const showEnded = $derived(summary.allEnded || (showEndedChoice ?? !collapseEndedAtStart));
  const visibleDays = $derived(getVisibleSessionDays(summary.days, showEnded));
  const canToggleEnded = $derived(summary.endedCount > 0 && !summary.allEnded);
  let showAllDays = $state(false);
  const dayWindow = $derived(limitSessionDays(visibleDays, summary.anchorDayKey, showAllDays));

  const total = $derived(summary.total);
  const uniformDurationMs = $derived(summary.uniformDurationMs);
  const headerCount = $derived.by(() => {
    const count = tf("virtualLiveSessionCount", { count: total });
    if (uniformDurationMs === null || total < 2) return count;
    const { value, unit } = getDurationParts(uniformDurationMs);
    const duration = new Intl.NumberFormat(locale, {
      style: "unit",
      unit,
      unitDisplay: "long"
    }).format(value);
    return `${count} · ${tf("virtualLiveSessionDurationEach", { duration })}`;
  });

  const notAvailable = (): string => t("shared.status.notAvailable");
  const formatTime = (value: number | null): string =>
    value === null ? notAvailable() : timeFormatter.format(value);
  const isSameDay = (left: number, right: number): boolean =>
    dayFormatter.format(left) === dayFormatter.format(right);
  const shortDateTime = (value: number): string =>
    `${dayFormatter.format(value)} ${timeFormatter.format(value)}`;
  // The chip end carries its date when the session crosses midnight.
  const chipEnd = (session: VirtualLiveSession): string =>
    session.startMs !== null && session.endMs !== null && !isSameDay(session.startMs, session.endMs)
      ? shortDateTime(session.endMs)
      : formatTime(session.endMs);
  // The chip shows the start alone when every session is as long; otherwise start–end.
  const chipText = (session: VirtualLiveSession): string =>
    uniformDurationMs === null
      ? `${formatTime(session.startMs)}–${chipEnd(session)}`
      : formatTime(session.startMs);
  const formatEnd = (session: VirtualLiveSession): string => {
    if (session.endMs === null) return notAvailable();
    return session.startMs !== null && isSameDay(session.startMs, session.endMs)
      ? timeFormatter.format(session.endMs)
      : formatDisplayDateTime(session.endMs, uiLocale, dateTimeFormat);
  };
  const fullRange = (session: VirtualLiveSession): string =>
    `${session.startMs === null ? notAvailable() : formatDisplayDateTime(session.startMs, uiLocale, dateTimeFormat)} – ${formatEnd(session)}`;
  const relativeStart = (session: VirtualLiveSession): string => {
    const { value, unit } = getRelativeTimeParts((session.startMs ?? nowMs) - nowMs);
    return relativeFormatter.format(value, unit);
  };
  const chipAccessibleText = (session: VirtualLiveSession): string =>
    [
      fullRange(session),
      session.isAfterEvent ? t("virtualLiveScheduleIsAfterEventLabel") : null,
      t(STATE_LABEL_KEY[session.state])
    ]
      .filter(Boolean)
      .join(", ");
  const dayCaption = (startMs: number | null, count: number): string => {
    const sessionCount = tf("virtualLiveSessionCount", { count });
    return startMs === null
      ? sessionCount
      : `${weekdayFormatter.format(startMs)} · ${sessionCount}`;
  };
  const toggleLabel = (): string =>
    tf(showEnded ? "virtualLiveSessionHideEnded" : "virtualLiveSessionShowEnded", {
      count: summary.endedCount
    });
  const dayToggleLabel = (): string =>
    showAllDays
      ? t("virtualLiveSessionShowFewerDays")
      : tf("virtualLiveSessionShowAllDays", { count: visibleDays.length });
</script>

<MysekaiDetailSection title={t("virtualLiveSessionsTitle")} count={headerCount}>
  {#if summary.current || summary.next}
    <div class="grid gap-2.5 sm:grid-cols-2" data-testid="virtual-live-session-summary">
      {#if summary.current}
        <div
          class="grid gap-1 rounded-lg bg-(--archive-surface-sunken) px-3.5 py-3 ring-1 ring-success/45 ring-inset"
        >
          <p class="flex items-center gap-1.5 text-xs font-semibold text-(--archive-text-default)">
            <span class="size-1.5 rounded-full bg-success" aria-hidden="true"></span>
            {t("virtualLiveSessionNowPlaying")}
          </p>
          <p class="text-base font-bold text-(--archive-text-strong) tabular-nums">
            {summary.current.startMs === null
              ? notAvailable()
              : shortDateTime(summary.current.startMs)} – {formatTime(summary.current.endMs)}
          </p>
        </div>
      {/if}
      {#if summary.next && summary.next.startMs !== null}
        <div class="grid gap-1 rounded-lg bg-(--archive-surface-sunken) px-3.5 py-3">
          <p class="text-xs font-semibold text-(--archive-text-muted)">
            {t("virtualLiveSessionNext")}
          </p>
          <p class="flex flex-wrap items-baseline gap-x-2 tabular-nums">
            <span class="text-base font-bold text-(--archive-text-strong)"
              >{shortDateTime(summary.next.startMs)}</span
            >
            <span class="text-xs text-(--archive-text-muted)">{relativeStart(summary.next)}</span>
          </p>
        </div>
      {/if}
    </div>
  {/if}

  <ol id={listId} class="grid gap-3.5" data-testid="virtual-live-session-days">
    {#each dayWindow.days as day (day.key)}
      <li class="grid gap-1.5 sm:grid-cols-[5.5rem_minmax(0,1fr)] sm:gap-3">
        <p class="flex flex-wrap items-baseline gap-x-2 sm:flex-col sm:gap-0.5 sm:pt-1.5">
          <span class="text-sm font-bold text-(--archive-text-strong) tabular-nums"
            >{day.startMs === null ? notAvailable() : dayFormatter.format(day.startMs)}</span
          >
          <span class="text-xs text-(--archive-text-muted)"
            >{dayCaption(day.startMs, day.sessions.length)}</span
          >
        </p>
        <ul class="flex flex-wrap gap-1.5">
          {#each day.sessions as session (session.key)}
            <li
              class={`inline-flex min-h-9 min-w-16 items-center justify-center gap-1 rounded-lg border px-2.5 py-1 text-sm tabular-nums ${STATE_CHIP_CLASS[session.state]}`}
              data-state={session.state}
            >
              {#if session.state === "now"}
                <span class="size-1.5 rounded-full bg-current" aria-hidden="true"></span>
              {/if}
              <span class="sr-only">{chipAccessibleText(session)}</span>
              <span aria-hidden="true">{chipText(session)}</span>
              {#if session.isAfterEvent}
                <span class="text-xs font-semibold opacity-80" aria-hidden="true"
                  >{t("virtualLiveScheduleIsAfterEventLabel")}</span
                >
              {/if}
            </li>
          {/each}
        </ul>
      </li>
    {/each}
  </ol>

  <div
    class="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-(--archive-border-subtle) pt-2 text-xs text-(--archive-text-muted)"
  >
    <!-- Each chip names its own state, so the legend is for sighted readers only. -->
    <ul class="flex flex-wrap items-center gap-x-4 gap-y-1 py-3" aria-hidden="true">
      {#each LEGEND_STATES as state (state)}
        <li class="flex items-center gap-1.5">
          <span class={`size-2.5 rounded-sm border ${STATE_CHIP_CLASS[state]}`}></span>
          {t(STATE_LABEL_KEY[state])}
        </li>
      {/each}
    </ul>
    {#if dayWindow.limited}
      <button
        type="button"
        class="btn btn-ghost btn-sm ms-auto min-h-11 gap-1 px-2 text-xs font-semibold text-primary"
        aria-expanded={showAllDays}
        aria-controls={listId}
        onclick={() => (showAllDays = !showAllDays)}
      >
        <Icon
          icon={showAllDays ? "mdi:chevron-up" : "mdi:chevron-down"}
          class="size-4"
          aria-hidden="true"
        />
        {dayToggleLabel()}
      </button>
    {/if}
    {#if canToggleEnded}
      <button
        type="button"
        class={`btn btn-ghost btn-sm min-h-11 ${dayWindow.limited ? "" : "ms-auto"} gap-1 px-2 text-xs font-semibold text-primary`}
        aria-expanded={showEnded}
        aria-controls={listId}
        onclick={() => (showEndedChoice = !showEnded)}
      >
        <Icon
          icon={showEnded ? "mdi:chevron-up" : "mdi:chevron-down"}
          class="size-4"
          aria-hidden="true"
        />
        {toggleLabel()}
      </button>
    {/if}
  </div>
</MysekaiDetailSection>
