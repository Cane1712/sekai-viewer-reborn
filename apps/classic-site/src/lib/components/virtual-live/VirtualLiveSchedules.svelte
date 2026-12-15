<!-- The clock moves every 30 seconds. -->
<script lang="ts">
  import DateTimeText from "#classic/components/classic/DateTimeText.svelte";
  import type { VirtualLiveSchedule } from "#content/lib/domain/virtual-live.js";
  import {
    getDateTimeFormatContext,
    getDateTimeFormatter
  } from "@platform/ui-shell/date-time-format";
  import {
    getVisibleSessionDays,
    summarizeVirtualLiveSessions
  } from "#content/lib/domain/virtual-live-sessions.js";
  import { normalizeUiLocale } from "#content/lib/i18n/region.js";

  type Props = {
    schedules: VirtualLiveSchedule[];
    uiLocale: string;
    labels: {
      start: string;
      end: string;
      afterEvent: string;
      nowPlaying: string;
      next: string;
      undated: string;
      sessionCount: (count: number) => string;
      showEnded: (count: number) => string;
      hideEnded: (count: number) => string;
    };
  };

  let { schedules, uiLocale, labels }: Props = $props();

  let nowMs = $state(Date.now());
  $effect(() => {
    const timer = setInterval(() => (nowMs = Date.now()), 30_000);
    return () => clearInterval(timer);
  });

  const listId = $props.id();
  const locale = $derived(normalizeUiLocale(uiLocale));
  const dateTimeFormat = getDateTimeFormatContext();
  const dayFormatter = $derived(
    getDateTimeFormatter(locale, dateTimeFormat, {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short"
    })
  );
  const summary = $derived(summarizeVirtualLiveSessions(schedules, nowMs));
  // Every session shows until the reader hides the ended ones.
  let hideEnded = $state(false);
  const showEnded = $derived(!hideEnded || summary.allEnded);
  const days = $derived(getVisibleSessionDays(summary.days, showEnded));
  const grouped = $derived(summary.days.length > 1);
  const canToggle = $derived(summary.endedCount > 0 && !summary.allEnded);
</script>

{#if summary.current || summary.next}
  <div class="mb-4 grid grid-cols-12 gap-2" data-testid="virtual-live-session-summary">
    {#if summary.current}
      <div class="col-span-12 sm:col-span-6">
        <div class="cv-paper cv-paper--outlined h-full p-2">
          <span class="cv-chip cv-chip--small cv-chip--success"
            ><span class="cv-chip__label">{labels.nowPlaying}</span></span
          >
          <p class="cv-body1 m-0 mt-1">
            <DateTimeText value={summary.current.startMs} locale={uiLocale} />
            –
            <DateTimeText value={summary.current.endMs} locale={uiLocale} />
          </p>
        </div>
      </div>
    {/if}
    {#if summary.next}
      <div class="col-span-12 sm:col-span-6">
        <div class="cv-paper cv-paper--outlined h-full p-2">
          <span class="cv-chip cv-chip--small cv-chip--primary cv-chip--outlined"
            ><span class="cv-chip__label">{labels.next}</span></span
          >
          <p class="cv-body1 m-0 mt-1">
            <DateTimeText value={summary.next.startMs} locale={uiLocale} />
          </p>
        </div>
      </div>
    {/if}
  </div>
{/if}

{#if canToggle}
  <div class="mb-2 flex justify-end">
    <button
      type="button"
      class="cv-button cv-button--primary cv-button--small"
      aria-expanded={showEnded}
      aria-controls={listId}
      onclick={() => (hideEnded = !hideEnded)}
    >
      {showEnded ? labels.hideEnded(summary.endedCount) : labels.showEnded(summary.endedCount)}
    </button>
  </div>
{/if}

<ul id={listId} class="m-0 grid list-none grid-cols-12 gap-2 p-0">
  {#each days as day (day.key)}
    {#if grouped}
      <li class="col-span-12" data-testid="virtual-live-session-day">
        <p class="cv-subtitle2 m-0 mt-2">
          {day.startMs === null ? labels.undated : dayFormatter.format(day.startMs)}
          <span class="cv-body2 cv-text-secondary"
            >· {labels.sessionCount(day.sessions.length)}</span
          >
        </p>
      </li>
    {/if}
    {#each day.sessions as session (session.key)}
      <li class="col-span-12 md:col-span-4 lg:col-span-3" data-state={session.state}>
        <div
          class="cv-paper cv-elevation-1 flex h-full flex-col gap-2 p-[2%]"
          class:opacity-60={session.state === "ended"}
        >
          <div>
            <p class="cv-body2 cv-text-secondary m-0">{labels.start}</p>
            <p class="cv-body1 m-0">
              <DateTimeText value={session.startMs} locale={uiLocale} />
            </p>
          </div>
          <div>
            <p class="cv-body2 cv-text-secondary m-0">{labels.end}</p>
            <p class="cv-body1 m-0">
              <DateTimeText value={session.endMs} locale={uiLocale} />
            </p>
          </div>
          {#if session.state === "now" || session.key === summary.next?.key || session.isAfterEvent}
            <div class="flex flex-wrap gap-1">
              {#if session.state === "now"}
                <span class="cv-chip cv-chip--small cv-chip--success"
                  ><span class="cv-chip__label">{labels.nowPlaying}</span></span
                >
              {:else if session.key === summary.next?.key}
                <span class="cv-chip cv-chip--small cv-chip--primary cv-chip--outlined"
                  ><span class="cv-chip__label">{labels.next}</span></span
                >
              {/if}
              {#if session.isAfterEvent}
                <span class="cv-chip cv-chip--small"
                  ><span class="cv-chip__label">{labels.afterEvent}</span></span
                >
              {/if}
            </div>
          {/if}
        </div>
      </li>
    {/each}
  {/each}
</ul>
