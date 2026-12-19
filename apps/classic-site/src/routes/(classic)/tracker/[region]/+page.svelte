<script lang="ts">
  import { goto, invalidate } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import "#classic/icons/routes/tracker.js";
  import type { SharedEventRewardRangeResponse } from "@platform/sekai-master-api-sdk";
  import { CardThumbnail, resolveCardRarityCount } from "@platform/ui-shell";

  import EventBanner from "#tools/lib/components/EventBanner.svelte";
  import ContentTrans from "#classic/components/classic/ContentTrans.svelte";
  import { pageContentTransText } from "#classic/content-translation.svelte.js";
  import {
    getEventBannerAssetURL,
    getHonorAssetURL,
    getLeaderCardAssetURL
  } from "#tools/lib/event-assets.js";
  import { selectRewardHonor } from "#tools/lib/reward-honor.js";
  import {
    getProfileCardLayers,
    toProfileHonorDegrees,
    type TrackerCardArt,
    type TrackerHonorLookup,
    type TrackerHonorMission,
    type TrackerLeaderCard,
    type TrackerProfileHonor,
    type TrackerProfileHonorDegree
  } from "#tools/lib/tracker-player-profile.js";
  import Icon from "@iconify/svelte";
  import {
    Accordion,
    Collapse,
    Countdown,
    Dialog,
    Select,
    Switch,
    Tabs,
    TextField
  } from "@platform/ui-classic";
  import { formatDateTime, getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { onMount, untrack } from "svelte";
  import { SvelteMap, SvelteSet } from "svelte/reactivity";
  import ClassicPage from "#classic/components/classic/ClassicPage.svelte";
  import ClassicSection from "#classic/components/classic/ClassicSection.svelte";
  import ComposedHonorDegree from "#classic/components/honor/ComposedHonorDegree.svelte";
  import { getClassicComposedCardThumbnailURL } from "#classic/composed-image.js";
  import RegionEventsList from "#classic/components/home/RegionEventsList.svelte";
  import { getClassicText } from "#classic/i18n/text.svelte.js";
  import { withBase } from "#classic/paths.js";
  import { getEventHref } from "#classic/site-links.js";
  import RankingHistoryChart from "#tools/lib/components/RankingHistoryChart.svelte";
  import GoalProjectionChart from "#tools/lib/components/GoalProjectionChart.svelte";
  import { getTrackerChapterCountdown } from "#tools/lib/tracker-countdown.js";
  import { getTrackerRankLadder, type TrackerRankLadder } from "#tools/lib/tracker-ladders.js";
  import {
    getNextTrackerRefreshDeadline,
    getTrackerPhase,
    parseTrackerTimestamp
  } from "#tools/lib/tracker-phase.js";
  import { createTrackerRows, type TrackerRow } from "#tools/lib/tracker-rows.js";
  import { getTrackerRankGaps } from "#tools/lib/tracker-gaps.js";
  import {
    calculateChapterRowSpeed,
    createChapterRows,
    type ChapterRow
  } from "#tools/lib/tracker-chapter-rows.js";
  import {
    calculateRecentRate,
    calculateRecentRates,
    sortTrackerRatePoints
  } from "#tools/lib/tracker-rates.js";
  import {
    calculateTrackerGoalPlan,
    type TrackerGoalPlan,
    type TrackerGoalResult
  } from "#tools/lib/tracker-goal.js";
  import { resolveTrackerEventId } from "#tools/lib/tracker-event-identity.js";
  import type { PageData } from "./$types";

  // The streamed parts' types, read from the load rather than from server modules.
  type EventTrackerResult = Awaited<PageData["trackerResult"]>;
  type EventRewardsResult = NonNullable<Awaited<PageData["rewards"]>>;
  type ChapterData = Awaited<PageData["chapters"]>;
  type RankableChapter = NonNullable<ChapterData>["rankings"][number]["chapter"];
  type EventPrediction = NonNullable<Awaited<PageData["prediction"]>>;

  type EventMetadata = {
    id: number;
    name: string;
    startAt: string | number | null;
    aggregateAt: string | number | null;
    closedAt: string | number | null;
    eventType?: string | null;
    assetBundleName?: string | null;
  };
  type CatalogStatus = "available" | "sdk-error" | "network-error" | "invalid-data";
  type EventSearchResponse = {
    status: CatalogStatus;
    events: EventMetadata[];
  };
  type Catalog = {
    status: CatalogStatus;
    currentStatus: CatalogStatus;
    selectedStatus: CatalogStatus;
    currentEvent: EventMetadata | null;
    selectedEvent: EventMetadata | null;
  };
  type TrackerPageReady = {
    catalog: Catalog | null;
    trackerResult: EventTrackerResult;
    resolvedEventId: number | null;
  };
  type GraphPoint = {
    rank: number;
    score: number;
    timestamp: string | null;
    userId: string | null | undefined;
    userName: string | null | undefined;
  };
  type RankingContext = { chapterId: number; chapterNo: number; charaId: number } | null;
  type TimePointGroup = {
    id: number;
    day: number;
    points: Array<{ timestamp: string; index: number }>;
  };
  type TimeTravelStatus =
    | "idle"
    | "loading"
    | "available"
    | "unavailable"
    | "sdk-error"
    | "network-error"
    | "invalid-data";

  type ExtendedData = {
    trackerReady?: Promise<TrackerPageReady>;
    rewards?: Promise<EventRewardsResult | null>;
    chapters?: Promise<ChapterData>;
    prediction?: Promise<EventPrediction | null>;
    isWorldBloom?: boolean | Promise<boolean>;
  };

  let { data }: { data: PageData } = $props();
  const text = getClassicText();
  const dateTimeFormat = getDateTimeFormatContext();
  let overviewExpanded = $state(false);
  let ladder = $state<TrackerRankLadder>("critical");
  let now = $state(Date.now());
  let hasMounted = $state(false);
  let trackerResult = $state<EventTrackerResult | null>(null);
  let trackerPageReady = $state<TrackerPageReady | null>(null);
  let trackerRequestIdentity = $state<string | null>(null);
  let catalog = $state<Catalog | null>(null);
  let eventQuery = $state("");
  let eventSearchStatus = $state<"idle" | "loading" | CatalogStatus>("idle");
  let eventSearchEvents = $state<EventMetadata[]>([]);
  let isEventPickerOpen = $state(false);
  let isEventPickerFocused = $state(false);
  let activeEventIndex = $state(-1);
  let rewards = $state<EventRewardsResult | null>(null);
  let chapters = $state<ChapterData | null>(null);
  let prediction = $state<EventPrediction | null>(null);
  let selectedChapterId = $state<number | null>(null);
  let selectedRankingTab = $state<"event" | number>("event");
  let selectedChapterRows = $state<ChapterRow[]>([]);
  let isTimeTravelActive = $state(false);
  let timePoints = $state<string[]>([]);
  let timePointsStatus = $state<TimeTravelStatus>("idle");
  let timePointIndex = $state(0);
  let snapshotRankings = $state<EventTrackerResult["rankings"] | null>(null);
  let snapshotTimestamp = $state<string | null>(null);
  let snapshotStatus = $state<TimeTravelStatus>("idle");
  let selectedRow = $state<TrackerRow<SharedEventRewardRangeResponse> | null>(null);
  let selectedRankingContext = $state<RankingContext>(null);
  let graphPoints = $state<GraphPoint[]>([]);
  let activeGraphPoint = $state<GraphPoint | null>(null);
  let graphMode = $state<"snapshot" | "trend">("snapshot");
  let graphStatus = $state<"idle" | "loading" | "available" | "empty" | "error">("idle");
  let goalTargetRank = $state<number | null>(null);
  let goalCurrentScore = $state<number | null>(null);
  let goalSafetyMarginPoints = $state<number | null>(1_000);
  let goalAvailablePlayHours = $state<number | null | undefined>(null);
  let goalResult = $state<TrackerGoalResult | null>(null);
  let shareMessage = $state("");
  let isRefreshing = $state(false);
  let eventPickerInput = $state<HTMLInputElement | HTMLTextAreaElement | null>(null);
  let isGoalDialogOpen = $state(false);
  let exportStatus = $state<"idle" | "preparing" | "failed" | "empty">("idle");
  const eventSearchCache = new SvelteMap<string, EventSearchResponse>();
  const eventSearchInFlight = new SvelteMap<string, Promise<EventSearchResponse>>();
  let snapshotTimer: ReturnType<typeof setTimeout> | undefined;
  let eventSearchTimer: number | undefined;
  let eventSearchRequestToken = 0;
  let shareMessageTimer: ReturnType<typeof setTimeout> | undefined;
  let refreshTimer: number | undefined;
  let refreshedDeadline: number | null = null;
  let timePointsRequestToken = 0;
  let snapshotRequestToken = 0;
  let graphRequestToken = 0;
  let graphIdentity: { eventId: number; rank: number } | null = null;
  let observedEventKey: number | null = null;
  let chapterRequestToken = 0;

  const extendedData = $derived(data as unknown as ExtendedData);
  const translate = $derived(text.t);
  const trackerPath = $derived(resolve("/(classic)/tracker/[region]", { region: data.region }));
  const trackerStatus = $derived(trackerResult?.status ?? null);
  const rankingErrorKey = $derived(
    trackerStatus === "upstream-error"
      ? "tracker.error.historyUpstream"
      : trackerStatus === "sdk-error"
        ? "tracker.error.sdk"
        : trackerStatus === "network-error"
          ? "tracker.error.network"
          : "tracker.error.invalidData"
  );
  const isTrackerLoading = $derived(trackerResult === null);
  const trackerIdentity = $derived(
    `${data.region}:${data.selectionStatus}:${data.selection.eventId ?? "live"}`
  );
  const queryEventId = $derived.by(() => {
    // A legacy `?id=` is moved to `?eventId=` before the page loads (hooks.server.ts).
    const value = page.url.searchParams.get("eventId");
    if (!value || !/^\d+$/.test(value)) return null;
    const eventId = Number(value);
    return Number.isSafeInteger(eventId) && eventId > 0 ? eventId : null;
  });
  const isExplicitSelection = $derived(queryEventId !== null || data.selection.eventId !== null);
  // The label is the name only; the id stays searchable.
  const formatEventLabel = (eventId: number, eventName?: string | null): string =>
    eventName ? pageContentTransText(`event_name:${eventId}`, eventName) : `#${eventId}`;
  const matchingEvents = $derived.by(() => {
    const query = eventQuery.trim().toLocaleLowerCase();
    const events = eventSearchEvents;
    return query
      ? events.filter((event) =>
          `${event.name} ${formatEventLabel(event.id, event.name)} ${event.id}`
            .toLocaleLowerCase()
            .includes(query)
        )
      : events;
  });
  const visibleMatchingEvents = $derived(matchingEvents.slice(0, 10));
  const eventSearchMessage = $derived(
    eventSearchStatus === "loading"
      ? translate("tracker.loadingMetadata")
      : eventSearchStatus === "available"
        ? visibleMatchingEvents.length
          ? ""
          : translate("shared.status.notAvailable")
        : eventSearchStatus === "idle"
          ? ""
          : translate(`tracker.metadataError.${eventSearchStatus}`)
  );
  const isInvalidSelection = $derived(data.selectionStatus === "invalid-event-id");
  // The server streams both requests, but the tracker body must not consume
  // either result until the shared readiness promise has settled.
  const isMetadataLoading = $derived(!isInvalidSelection && trackerPageReady === null);
  const eventKey = $derived(
    resolveTrackerEventId({
      selectedEventId: queryEventId ?? data.selection.eventId,
      resultSelectionEventId:
        trackerResult?.selection.mode === "history" ? trackerResult.selection.eventId : null,
      catalogCurrentEventId: trackerPageReady?.resolvedEventId ?? null
    })
  );
  const selectedEvent = $derived.by(() => {
    if (eventKey === null) return null;
    const event = isExplicitSelection ? catalog?.selectedEvent : catalog?.currentEvent;
    return event?.id === eventKey ? event : null;
  });

  // Only a catalog-confirmed event gets a link; a raw `?eventId=` may not exist.
  const contentSiteEventHref = $derived(getEventHref(data.region, selectedEvent?.id ?? null));

  const eventBannerUrl = $derived(
    selectedEvent?.assetBundleName
      ? getEventBannerAssetURL(selectedEvent.assetBundleName, data.region)
      : null
  );
  const eventTypeLabel = $derived.by(() => {
    const eventType = selectedEvent?.eventType;
    if (eventType === "world_bloom" || isWorldBloom)
      return translate("shared.game.eventType.worldLink");
    if (eventType === "marathon") return translate("shared.game.eventType.marathon");
    if (eventType === "cheerful_carnival")
      return translate("shared.game.eventType.cheerfulCarnival");
    return null;
  });
  const eventMeta = $derived(
    [eventKey === null ? null : `#${eventKey}`, eventTypeLabel, translate(`region.${data.region}`)]
      .filter((part) => part !== null)
      .join(" · ")
  );

  const pickerValue = $derived(
    eventKey === null ? "" : formatEventLabel(eventKey, selectedEvent?.name)
  );

  const currentEventId = $derived(
    !isExplicitSelection
      ? (trackerPageReady?.resolvedEventId ?? null)
      : (catalog?.currentEvent?.id ?? null)
  );

  const currentMetadataUnavailable = $derived(
    catalog !== null && (catalog.currentStatus !== "available" || catalog.currentEvent === null)
  );
  const isCurrentEventKnown = $derived(currentEventId !== null);
  const isCurrentEvent = $derived(
    isCurrentEventKnown && eventKey !== null && currentEventId === eventKey
  );
  const isHistoricalEvent = $derived(
    isExplicitSelection && !isCurrentEvent && (isCurrentEventKnown || currentMetadataUnavailable)
  );
  const phase = $derived(
    getTrackerPhase({
      startAt: selectedEvent?.startAt,
      aggregateAt: selectedEvent?.aggregateAt,
      now
    })
  );
  // JP live rankings only (not time travel, not chapters).
  const showPrediction = $derived(
    data.region === "jp" &&
      isCurrentEvent &&
      phase === "live" &&
      snapshotTimestamp === null &&
      !isTimeTravelActive &&
      selectedRankingTab === "event"
  );
  const eventPrediction = $derived(
    showPrediction && prediction !== null && prediction.eventId === eventKey ? prediction : null
  );
  const formatPrediction = (rank: number): string => {
    const score = eventPrediction?.scores[rank];
    return score === undefined ? translate("shared.status.notAvailable") : String(score);
  };
  const activityLabel = $derived(
    isHistoricalEvent
      ? translate("tracker.historical")
      : currentMetadataUnavailable || !isCurrentEvent
        ? translate("tracker.phaseUnavailable")
        : phase === "live"
          ? translate("tracker.live")
          : phase === "finished"
            ? translate("tracker.savedRankings")
            : translate("tracker.phaseUnavailable")
  );
  // The countdown is the current event's, whatever event is selected.
  const currentEventEndAt = $derived.by(() => {
    const current = catalog?.currentEvent ?? (isCurrentEvent ? selectedEvent : null);
    return parseTrackerTimestamp(current?.aggregateAt ?? current?.closedAt ?? null);
  });
  // An event that has not begun counts down to its start, then (the clock re-keys) to its end.
  const currentEventStartAt = $derived.by(() => {
    const current = catalog?.currentEvent ?? (isCurrentEvent ? selectedEvent : null);
    return parseTrackerTimestamp(current?.startAt ?? null);
  });
  const currentEventStartsLater = $derived(
    currentEventStartAt !== null && currentEventStartAt > now
  );
  const countdownLabels = $derived({
    day: translate("tracker.classic.countdownDay"),
    hour: translate("tracker.classic.countdownHour"),
    minute: translate("tracker.classic.countdownMinute"),
    second: translate("tracker.classic.countdownSecond")
  });
  const displayRankings = $derived(snapshotRankings ?? trackerResult?.rankings ?? []);

  const getReward = (rank: number): SharedEventRewardRangeResponse | null =>
    rewards?.status === "available"
      ? (rewards.items.find((reward) => {
          const fromRank = reward.fromRank;
          const toRank = reward.toRank;

          return (
            typeof fromRank === "number" &&
            typeof toRank === "number" &&
            rank >= fromRank &&
            rank <= toRank
          );
        }) ?? null)
      : null;
  const rows = $derived(
    createTrackerRows({
      ladderRanks: getTrackerRankLadder(ladder),
      rankings: displayRankings,
      startAt: selectedEvent?.startAt,
      getReward
    })
  );
  const chapterIsCurrent = (chapter: RankableChapter): boolean => {
    const startAt = parseTrackerTimestamp(chapter.chapterStartAt);
    const endAt = parseTrackerTimestamp(chapter.chapterEndAt);
    return startAt !== null && now >= startAt && (endAt === null || now < endAt);
  };
  const selectedChapter = $derived(
    chapters?.rankings.find(({ chapter }) => chapter.id === selectedChapterId) ??
      chapters?.rankings.find(({ chapter }) => chapterIsCurrent(chapter)) ??
      chapters?.rankings[0] ??
      null
  );
  let isWorldBloom = $state(false);
  const chapterRows = $derived<TrackerRow<SharedEventRewardRangeResponse>[]>(
    selectedChapterRows.map((row) => ({
      ladderRank: row.rank,
      status: row.status,
      ranking: row,
      score: row.score,
      speedPerHour: calculateChapterRowSpeed({
        score: row.score,
        startAt: selectedChapter?.chapter.chapterStartAt,
        timestamp: row.timestamp
      }),
      reward: getReward(row.rank),
      graphPoint:
        row.score === null ? null : { rank: row.rank, score: row.score, timestamp: row.timestamp }
    }))
  );
  const activeRankingRows = $derived(
    selectedRankingTab === "event" || !selectedChapter ? rows : chapterRows
  );
  // A chapter ranking's capture time (its first row's timestamp) can differ from the event's.
  const chapterCapturedAt = $derived(
    selectedRankingTab === "event" || !selectedChapter
      ? null
      : (selectedChapterRows.find((row) => row.timestamp !== null)?.timestamp ?? null)
  );
  const availableRankingRows = $derived(
    activeRankingRows.filter((row) => row.status === "available")
  );
  const rankGaps = $derived(getTrackerRankGaps(availableRankingRows));
  const goalRankOptions = $derived(
    activeRankingRows.filter(
      (row) =>
        row.status === "available" &&
        row.score !== null &&
        parseTrackerTimestamp(row.ranking?.timestamp) !== null
    )
  );
  const goalLineRow = $derived(
    goalRankOptions.find((row) => row.ladderRank === goalTargetRank) ?? null
  );
  const goalLineRowCapturedAt = $derived(parseTrackerTimestamp(goalLineRow?.ranking?.timestamp));
  const goalLineCapturedAt = $derived(goalLineRowCapturedAt);
  const goalTargetRate = $derived(goalLineRow?.speedPerHour ?? null);
  const goalCurrentScoreValid = $derived(
    goalCurrentScore !== null && Number.isSafeInteger(goalCurrentScore) && goalCurrentScore >= 0
  );
  const goalSafetyMarginValid = $derived(
    goalSafetyMarginPoints !== null &&
      Number.isSafeInteger(goalSafetyMarginPoints) &&
      goalSafetyMarginPoints >= 0
  );
  const goalAvailablePlayHoursValid = $derived(
    goalAvailablePlayHours === null ||
      goalAvailablePlayHours === undefined ||
      (Number.isFinite(goalAvailablePlayHours) && goalAvailablePlayHours >= 0)
  );

  const goalChapterIsLive = $derived.by(() => {
    if (selectedRankingTab === "event") return true;
    const chapter = selectedChapter?.chapter;
    if (!chapter) return false;
    const startAt = parseTrackerTimestamp(chapter.chapterStartAt);
    const deadlineAt = parseTrackerTimestamp(chapter.aggregateAt ?? chapter.chapterEndAt);
    return startAt !== null && deadlineAt !== null && startAt <= now && now < deadlineAt;
  });
  const goalDeadlineAt = $derived.by(() => {
    if (!isCurrentEvent || snapshotTimestamp !== null || phase !== "live" || !goalChapterIsLive)
      return null;
    const deadline =
      selectedRankingTab === "event"
        ? selectedEvent?.aggregateAt
        : (selectedChapter?.chapter.aggregateAt ?? selectedChapter?.chapter.chapterEndAt);
    const deadlineAt = parseTrackerTimestamp(deadline);
    return deadlineAt !== null && deadlineAt > now ? deadlineAt : null;
  });
  const goalCanUseLiveData = $derived(
    trackerStatus === "available" &&
      goalDeadlineAt !== null &&
      goalLineRow !== null &&
      goalLineCapturedAt !== null
  );
  const goalHasTargetRate = $derived(goalTargetRate !== null && Number.isFinite(goalTargetRate));
  const goalPlan = $derived<TrackerGoalPlan | null>(
    goalCanUseLiveData &&
      goalCurrentScoreValid &&
      goalSafetyMarginValid &&
      goalAvailablePlayHoursValid &&
      goalHasTargetRate &&
      goalResult?.status === "ready"
      ? goalResult
      : null
  );
  const goalCanSubmit = $derived(
    goalCanUseLiveData &&
      goalHasTargetRate &&
      goalCurrentScoreValid &&
      goalSafetyMarginValid &&
      goalAvailablePlayHoursValid
  );
  const activeRankingContext = $derived<RankingContext>(
    selectedRankingTab === "event" || !selectedChapter
      ? null
      : {
          chapterId: selectedChapter.chapter.id,
          chapterNo: selectedChapter.chapter.chapterNo,
          charaId: selectedChapter.chapter.gameCharacterId
        }
  );
  const chapterCountdown = $derived(
    selectedChapter
      ? getTrackerChapterCountdown({
          currentStartAt: selectedChapter.chapter.chapterStartAt,
          nextStartAt:
            chapters?.rankings[
              chapters.rankings.findIndex(
                ({ chapter }) => chapter.id === selectedChapter.chapter.id
              ) + 1
            ]?.chapter.chapterStartAt ?? null,
          currentEndAt: selectedChapter.chapter.aggregateAt ?? selectedChapter.chapter.chapterEndAt,
          now
        })
      : null
  );
  const selectRankingTab = (tab: "event" | number): void => {
    selectedRankingTab = tab;
    if (typeof tab === "number") selectedChapterId = tab;
    else selectedChapterId = null;
    goalResult = null;
    goalTargetRank = goalRankOptions[0]?.ladderRank ?? null;
  };
  const nextRefreshAt = $derived(
    isCurrentEvent && phase !== "upcoming"
      ? getNextTrackerRefreshDeadline({ aggregateAt: selectedEvent?.aggregateAt ?? null, now })
      : null
  );
  const nextRefreshSeconds = $derived(
    nextRefreshAt === null ? null : Math.max(0, Math.ceil((nextRefreshAt - now) / 1000))
  );
  const selectedTimePoint = $derived(timePoints[timePointIndex] ?? null);
  const rankingLoading = $derived(isRefreshing || snapshotStatus === "loading");
  const sortedGraphPoints = $derived(sortTrackerRatePoints(graphPoints));
  const recentRateTarget = $derived(activeGraphPoint ?? sortedGraphPoints.at(-1) ?? null);
  const recentRates = $derived(calculateRecentRates(graphPoints, recentRateTarget));
  // From the first point, and from 24 h and 1 h before the latest point.
  const graphSpeeds = $derived.by(() => {
    const last = sortedGraphPoints.at(-1) ?? null;
    const first = sortedGraphPoints[0] ?? null;
    const lastAt = parseTrackerTimestamp(last?.timestamp);
    const firstAt = parseTrackerTimestamp(first?.timestamp);
    const allTime =
      last && first && lastAt !== null && firstAt !== null && lastAt > firstAt
        ? (last.score - first.score) / ((lastAt - firstAt) / 3_600_000)
        : null;
    return {
      allTime,
      last24h: calculateRecentRate(graphPoints, last, 24),
      last1h: calculateRecentRate(graphPoints, last, 1)
    };
  });

  const formatNumber = (value: number | null): string =>
    value === null
      ? translate("shared.status.notAvailable")
      : new Intl.NumberFormat(text.locale).format(value);
  const formatSpeed = (value: number | null): string =>
    value === null
      ? translate("tracker.speedUnavailable")
      : `${new Intl.NumberFormat(text.locale, { maximumFractionDigits: 0 }).format(value)} /h`;
  /** A bare rounded number, no grouping ("450000525"). */
  const formatPlainNumber = (value: number | null): string =>
    value === null || !Number.isFinite(value)
      ? translate("shared.status.notAvailable")
      : String(Math.round(value));
  /** Points per hour with two decimals. */
  const formatSpeedTableValue = (value: number | null): string =>
    value === null || !Number.isFinite(value)
      ? translate("tracker.classic.noEnoughData")
      : value.toFixed(2);
  const rankingTabs = $derived([
    { value: "event", label: translate("tracker.eventRankings") },
    ...(chapters?.rankings ?? []).map(({ chapter }) => ({
      value: String(chapter.id),
      label:
        // After the event has ended the last chapter is over too and carries no mark.
        chapterIsCurrent(chapter)
          ? `${interpolate("tracker.chapter", { number: chapter.chapterNo })} · ${translate("tracker.currentChapter")}`
          : interpolate("tracker.chapter", { number: chapter.chapterNo })
    }))
  ]);
  const formatGoalNumber = (value: number, maximumFractionDigits = 1): string =>
    new Intl.NumberFormat(text.locale, {
      maximumFractionDigits,
      minimumFractionDigits: 0
    }).format(value);
  const formatGoalApproxNumber = (value: number, maximumFractionDigits = 1): string =>
    interpolate("tracker.goalApproxValue", {
      value: formatGoalNumber(value, maximumFractionDigits)
    });
  const formatGoalRate = (value: number): string =>
    interpolate("tracker.goalApproxRate", { value: formatGoalNumber(value) });
  const formatGoalDaily = (value: number): string =>
    interpolate("tracker.goalApproxDaily", { value: formatGoalNumber(value) });
  const formatTimestamp = (value: string | number | null | undefined): string => {
    if (value === null || value === undefined) return translate("shared.status.notAvailable");
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? translate("shared.status.notAvailable")
      : formatDateTime(date, text.locale, dateTimeFormat, {
          dateStyle: "medium",
          timeStyle: "short",
          // Keep SSR deterministic, then show the ranking timestamp in the viewer's local time.
          ...(hasMounted ? {} : { timeZone: "UTC" })
        });
  };
  const formatRealtime = (value: string | number | null | undefined): string => {
    if (value === null || value === undefined) return translate("shared.status.notAvailable");
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? translate("shared.status.notAvailable")
      : formatDateTime(date, text.locale, dateTimeFormat, {
          dateStyle: "short",
          timeStyle: "medium",
          ...(hasMounted ? {} : { timeZone: "UTC" })
        });
  };
  const formatSnapshotDate = (value: string): string | null => {
    const date = new Date(value);
    return Number.isNaN(date.getTime())
      ? null
      : formatDateTime(date, text.locale, dateTimeFormat, {
          dateStyle: "medium",
          ...(hasMounted ? {} : { timeZone: "UTC" })
        });
  };
  const timePointGroups = $derived.by<TimePointGroup[]>(() => {
    const eventStart = parseTrackerTimestamp(selectedEvent?.startAt);
    const groups: TimePointGroup[] = [];
    for (const [index, timestamp] of timePoints.entries()) {
      const pointAt = parseTrackerTimestamp(timestamp);
      // A day is a continuous 24-hour event interval; local midnight is display-only.
      const day =
        eventStart !== null && pointAt !== null
          ? Math.max(1, Math.floor((pointAt - eventStart) / 86_400_000) + 1)
          : index + 1;
      const group = groups.at(-1);
      if (group?.day === day) group.points.push({ timestamp, index });
      else groups.push({ id: groups.length, day, points: [{ timestamp, index }] });
    }
    return groups;
  });
  const selectedTimePointGroup = $derived(
    timePointGroups.find((group) => group.points.some((point) => point.index === timePointIndex)) ??
      timePointGroups.at(-1) ??
      null
  );
  const formatActivityDay = (group: TimePointGroup): string => {
    const start = group.points[0]?.timestamp;
    const end = group.points.at(-1)?.timestamp;
    const startDate = start ? formatSnapshotDate(start) : null;
    const endDate = end ? formatSnapshotDate(end) : null;
    const label = interpolate("tracker.activityDay", { day: group.day });
    return startDate && endDate && startDate !== endDate
      ? `${label} · ${startDate}–${endDate}`
      : label;
  };
  const interpolate = (key: string, values: Record<string, string | number>): string =>
    Object.entries(values).reduce(
      (message, [name, value]) => message.replace(`{${name}}`, String(value)),
      translate(key)
    );
  const endpoint = (path: string, params: Record<string, string>): string =>
    `${trackerPath}/${path}?${new URLSearchParams(params)}`;
  async function fetchJsonWithDeadline<Payload>(url: string): Promise<{
    response: Response;
    payload: Payload;
  }> {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15_000);
    try {
      const response = await fetch(url, { signal: controller.signal });
      const payload = (await response.json()) as Payload;
      return { response, payload };
    } finally {
      window.clearTimeout(timeout);
    }
  }
  const isCatalogStatus = (value: unknown): value is CatalogStatus =>
    value === "available" ||
    value === "sdk-error" ||
    value === "network-error" ||
    value === "invalid-data";
  const isEventMetadata = (value: unknown): value is EventMetadata => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return false;
    const event = value as Record<string, unknown>;

    return (
      typeof event.id === "number" &&
      Number.isSafeInteger(event.id) &&
      event.id > 0 &&
      typeof event.name === "string"
    );
  };
  const parseEventSearchResponse = (payload: unknown): EventSearchResponse => {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return { status: "invalid-data", events: [] };
    }
    const source = payload as Record<string, unknown>;
    const status = isCatalogStatus(source.status) ? source.status : "invalid-data";
    const events = Array.isArray(source.events)
      ? source.events.filter((event): event is EventMetadata => isEventMetadata(event))
      : [];
    return { status, events };
  };
  const eventSearchKey = (query: string): string =>
    `${data.region}:${query.trim().toLocaleLowerCase()}`;
  const requestEventSearch = (query: string): Promise<EventSearchResponse> => {
    const key = eventSearchKey(query);
    const cached = eventSearchCache.get(key);
    if (cached) return Promise.resolve(cached);
    const existing = eventSearchInFlight.get(key);
    if (existing) return existing;

    const request = fetchJsonWithDeadline<unknown>(endpoint("events", { query }))
      .then(({ response, payload }) =>
        response.ok
          ? parseEventSearchResponse(payload)
          : ({ status: "network-error", events: [] } satisfies EventSearchResponse)
      )
      .catch((): EventSearchResponse => ({ status: "network-error", events: [] }))
      .then((result) => {
        if (result.status === "available") eventSearchCache.set(key, result);
        return result;
      });
    eventSearchInFlight.set(key, request);
    void request
      .finally(() => {
        if (eventSearchInFlight.get(key) === request) eventSearchInFlight.delete(key);
      })
      .catch(() => undefined);
    return request;
  };
  const loadEventSearch = async (query: string, requestToken: number): Promise<void> => {
    const result = await requestEventSearch(query);
    if (requestToken !== eventSearchRequestToken || eventQuery.trim() !== query) return;
    eventSearchEvents = result.events;
    eventSearchStatus = result.status;
    isEventPickerOpen = true;
    activeEventIndex = -1;
  };
  const isPositiveEventIdQuery = (value: string): boolean => /^[1-9]\d*$/.test(value);
  const scheduleEventSearch = (value: string): void => {
    if (eventSearchTimer !== undefined) window.clearTimeout(eventSearchTimer);
    const requestToken = ++eventSearchRequestToken;
    const query = value.trim();
    eventSearchEvents = [];
    eventSearchStatus = "idle";
    if (!query) {
      isEventPickerOpen = false;
      return;
    }

    isEventPickerOpen = true;
    eventSearchStatus = "loading";
    eventSearchTimer = window.setTimeout(
      () => {
        eventSearchTimer = undefined;
        void loadEventSearch(query, requestToken);
      },
      isPositiveEventIdQuery(query) ? 0 : 220
    );
  };
  const isTimeTravelStatus = (
    value: unknown
  ): value is Exclude<TimeTravelStatus, "idle" | "loading"> =>
    value === "available" ||
    value === "unavailable" ||
    value === "sdk-error" ||
    value === "network-error" ||
    value === "invalid-data";
  const timeTravelMessage = (
    status: TimeTravelStatus,
    subject: "timePoint" | "snapshot"
  ): string =>
    status === "unavailable"
      ? translate(`tracker.${subject}Unavailable`)
      : translate(`tracker.${subject}Error.${status}`);
  const navigateToEvent = (eventId: number | null): void => {
    eventSearchRequestToken += 1;
    if (eventSearchTimer !== undefined) window.clearTimeout(eventSearchTimer);
    eventSearchTimer = undefined;
    isEventPickerOpen = false;
    isEventPickerFocused = false;
    activeEventIndex = -1;
    void goto(
      eventId === null
        ? trackerPath
        : `${trackerPath}?${new URLSearchParams({ eventId: String(eventId) })}`
    );
  };
  const selectEvent = (event: EventMetadata): void => {
    eventQuery = formatEventLabel(event.id, event.name);
    navigateToEvent(event.id);
  };
  const handleEventPickerInput = (value: string): void => {
    eventQuery = value;
    activeEventIndex = -1;
    scheduleEventSearch(value);
  };
  const clearEventSearch = (): void => {
    eventQuery = "";
    scheduleEventSearch("");
    activeEventIndex = -1;
    isEventPickerFocused = true;
    eventPickerInput?.focus();
  };
  const handleEventPickerKeydown = (event: KeyboardEvent): void => {
    if (event.key === "Escape") {
      isEventPickerOpen = false;
      activeEventIndex = -1;
      return;
    }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (eventSearchStatus !== "available" || !visibleMatchingEvents.length) return;
      event.preventDefault();
      isEventPickerOpen = true;
      const direction = event.key === "ArrowDown" ? 1 : -1;
      activeEventIndex = visibleMatchingEvents.length
        ? (activeEventIndex + direction + visibleMatchingEvents.length) %
          visibleMatchingEvents.length
        : -1;
      return;
    }
    if (event.key !== "Enter") return;
    event.preventDefault();
    const activeEvent = activeEventIndex >= 0 ? visibleMatchingEvents[activeEventIndex] : null;
    if (activeEvent) {
      selectEvent(activeEvent);
      return;
    }
    const trimmedQuery = eventQuery.trim();
    if (!trimmedQuery) {
      navigateToEvent(null);
      return;
    }
    if (isPositiveEventIdQuery(trimmedQuery)) navigateToEvent(Number(trimmedQuery));
  };
  const formatRewardRange = (reward: SharedEventRewardRangeResponse | null): string => {
    return selectRewardHonor(reward).label ?? translate("tracker.degreeUnavailable");
  };
  // These thumbnail frames get their height from `aspect-ratio`. Safari does not resolve
  // a percentage height against that, and draws the art at its natural height, so the art
  // is pinned to the frame's edges instead.
  const TRACKER_ART_FILL_CLASS = "absolute inset-0 size-full object-cover";
  // Local title art (`/degree/...`) is one of this build's static files, under its base path.
  const resolveHonorAsset = (bundlePath: string, resourceName: string): string | null => {
    const url = getHonorAssetURL(bundlePath, resourceName, data.region);
    return url?.startsWith("/degree/") ? withBase(url) : url;
  };
  const profileCardLayers = (
    art: TrackerCardArt,
    leaderCard: TrackerLeaderCard
  ): ReturnType<typeof getProfileCardLayers> =>
    getProfileCardLayers(art, leaderCard).map((layer) => ({
      ...layer,
      href: withBase(layer.href)
    }));
  const getRewardHonorMedia = (reward: SharedEventRewardRangeResponse | null) => {
    const honor = selectRewardHonor(reward).honor;
    if (!honor) return null;
    const bodyBundle =
      honor.kind === "rank-match"
        ? `rank_live/honor/${honor.backgroundAssetBundleName ?? honor.assetBundleName}`
        : `honor/${honor.assetBundleName}`;
    return resolveHonorAsset(bodyBundle, "degree_main.png") ? honor : null;
  };
  /** The reward title's art replaces its text label; the text stays as a fallback. */
  const hasRewardHonorMedia = (reward: SharedEventRewardRangeResponse | null): boolean =>
    getRewardHonorMedia(reward) !== null;
  const refresh = async (): Promise<void> => {
    isRefreshing = true;
    try {
      await invalidate("tools-site:tracker:rankings");
    } finally {
      isRefreshing = false;
    }
  };
  const createTrackerNetworkFailure = (): EventTrackerResult => ({
    selection:
      data.selection.eventId === null
        ? { mode: "live", eventId: null }
        : { mode: "history", eventId: data.selection.eventId },
    loadedAt: null,
    status: "network-error",
    rankings: []
  });
  const createCatalogNetworkFailure = (): Catalog => ({
    status: "network-error",
    currentStatus: "network-error",
    selectedStatus: "network-error",
    currentEvent: null,
    selectedEvent: null
  });
  const toNumber = (value: unknown): number | null => {
    const parsed =
      typeof value === "number" ? value : typeof value === "string" ? Number(value) : Number.NaN;
    return Number.isFinite(parsed) ? parsed : null;
  };
  const normalizePoint = (value: unknown, rank: number): GraphPoint | null => {
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    const record = value as Record<string, unknown>;
    const score = toNumber(record.score ?? record.eventPoint ?? record.rankingScore);
    return score === null
      ? null
      : {
          rank: toNumber(record.rank ?? record.ranking) ?? rank,
          score,
          timestamp: typeof record.timestamp === "string" ? record.timestamp : null,
          userId: typeof record.userId === "string" ? record.userId : null,
          userName: typeof record.userName === "string" ? record.userName : null
        };
  };
  const fetchGraphPoints = async (
    eventId: number,
    rank: number,
    timestamp?: string,
    context: RankingContext = null
  ): Promise<GraphPoint[]> => {
    const params: Record<string, string> = { eventId: String(eventId), rank: String(rank) };
    if (timestamp) params.timestamp = timestamp;
    if (context) params.charaId = String(context.charaId);
    const { response, payload } = await fetchJsonWithDeadline<{
      status?: string;
      points?: unknown;
    }>(endpoint("graph", params));
    if (!response.ok || payload.status !== "available" || !Array.isArray(payload.points))
      throw new Error("Ranking graph unavailable");
    return payload.points
      .map((point) => normalizePoint(point, rank))
      .filter((point): point is GraphPoint => point !== null);
  };
  // Leader card art for avatars by `{region}:{cardId}`; null once looked up and missing.
  const cardArtByKey = new SvelteMap<string, TrackerCardArt | null>();
  const requestedCardKeys = new SvelteSet<string>();
  const cardArtKey = (cardId: number): string => `${data.region}:${cardId}`;
  // The JP bucket is the most complete (TW and KR lack many thumbnails), so it loads first with
  // the page's region as the fallback.
  const getLeaderCardFallbackURL = (
    variant: "thumbnail" | "member-small",
    assetBundleName: string,
    trained: boolean
  ): string | null =>
    data.region === "jp"
      ? null
      : getLeaderCardAssetURL(variant, assetBundleName, trained, data.region);

  const getCardArt = (leaderCard: TrackerLeaderCard | null | undefined): TrackerCardArt | null =>
    leaderCard ? (cardArtByKey.get(cardArtKey(leaderCard.cardId)) ?? null) : null;

  const loadCardArt = async (ids: number[]): Promise<void> => {
    const keys = ids.map(cardArtKey);
    try {
      const { response, payload } = await fetchJsonWithDeadline<{ cards?: unknown }>(
        endpoint("cards", { ids: ids.join(",") })
      );
      if (!response.ok || !Array.isArray(payload.cards)) throw new Error("Card lookup failed");
      const cards = payload.cards as TrackerCardArt[];
      ids.forEach((id, index) =>
        cardArtByKey.set(keys[index], cards.find((card) => card.id === id) ?? null)
      );
    } catch {
      // Avatars keep their placeholder; the next ranking update retries these cards.
      for (const key of keys) requestedCardKeys.delete(key);
    }
  };
  $effect(() => {
    const ids = [
      ...new Set(
        activeRankingRows.flatMap((row) =>
          row.status === "available" && row.ranking?.leaderCard
            ? [row.ranking.leaderCard.cardId]
            : []
        )
      )
    ].filter((id) => untrack(() => !requestedCardKeys.has(cardArtKey(id))));
    if (ids.length === 0) return;
    untrack(() => {
      for (const id of ids) requestedCardKeys.add(cardArtKey(id));
    });
    void loadCardArt(ids);
  });

  let profileHonorStatus = $state<"idle" | "loading" | "available" | "error">("idle");
  let profileHonorDegrees = $state<TrackerProfileHonorDegree[]>([]);
  let profileHonorRequestToken = 0;
  const loadProfileHonors = async (
    profileHonors: readonly TrackerProfileHonor[] = selectedRow?.ranking?.profileHonors ?? [],
    honorMissions: readonly TrackerHonorMission[] = selectedRow?.ranking?.honorMissions ?? []
  ): Promise<void> => {
    const requestToken = ++profileHonorRequestToken;
    profileHonorDegrees = [];
    if (profileHonors.length === 0) {
      profileHonorStatus = "available";
      return;
    }
    profileHonorStatus = "loading";
    const idsOf = (kind: TrackerProfileHonor["kind"]): string =>
      profileHonors
        .filter((honor) => honor.kind === kind)
        .map((honor) => honor.honorId)
        .join(",");
    try {
      const { response, payload } = await fetchJsonWithDeadline<
        Partial<TrackerHonorLookup> & { status?: unknown }
      >(endpoint("honors", { honors: idsOf("normal"), bonds: idsOf("bonds") }));
      if (requestToken !== profileHonorRequestToken) return;
      if (!response.ok || payload.status !== "available") throw new Error("Title lookup failed");
      profileHonorDegrees = toProfileHonorDegrees(
        profileHonors,
        {
          honors: Array.isArray(payload.honors) ? payload.honors : [],
          bondsHonors: Array.isArray(payload.bondsHonors) ? payload.bondsHonors : [],
          bondsViewData: payload.bondsViewData ?? null
        },
        honorMissions
      );
      profileHonorStatus = "available";
    } catch {
      if (requestToken === profileHonorRequestToken) profileHonorStatus = "error";
    }
  };

  const openDetails = (
    row: TrackerRow<SharedEventRewardRangeResponse>,
    context: RankingContext = null
  ): void => {
    if (row.status === "unavailable") return;
    // One row is open at a time, since the graph and title lookups belong to the open row.
    if (
      selectedRow?.ladderRank === row.ladderRank &&
      selectedRankingContext?.chapterId === context?.chapterId
    ) {
      closeDetails();
      return;
    }
    selectedRow = row;
    selectedRankingContext = context;
    graphRequestToken += 1;
    graphIdentity = null;
    graphPoints = [];
    activeGraphPoint = null;
    graphStatus = "idle";
    void openGraph(row);
    void loadProfileHonors(row.ranking?.profileHonors ?? [], row.ranking?.honorMissions ?? []);
  };
  const handleRankingRowClick = (
    event: MouseEvent,
    row: TrackerRow<SharedEventRewardRangeResponse>,
    context: RankingContext = null
  ): void => {
    if (event.target instanceof Element && event.target.closest("button, a, input")) return;
    openDetails(row, context);
  };
  const closeDetails = (): void => {
    selectedRow = null;
    selectedRankingContext = null;
    graphRequestToken += 1;
    graphIdentity = null;
    graphPoints = [];
    activeGraphPoint = null;
    graphStatus = "idle";
  };
  const isRowOpen = (
    row: TrackerRow<SharedEventRewardRangeResponse>,
    context: RankingContext
  ): boolean =>
    selectedRow?.ladderRank === row.ladderRank &&
    (selectedRankingContext?.chapterId ?? null) === (context?.chapterId ?? null);
  const openGraph = async (row = selectedRow): Promise<void> => {
    if (!row || eventKey === null) return;
    const requestToken = ++graphRequestToken;
    const requestEventKey = eventKey;
    const requestRank = row.ladderRank;
    graphIdentity = { eventId: requestEventKey, rank: requestRank };
    const requestTimestamp = snapshotTimestamp;
    graphStatus = "loading";
    graphPoints = [];
    activeGraphPoint = null;
    graphMode = requestTimestamp ? "snapshot" : "trend";
    const isCurrentRequest = (): boolean =>
      requestToken === graphRequestToken &&
      eventKey === requestEventKey &&
      graphIdentity?.eventId === requestEventKey &&
      graphIdentity.rank === requestRank;
    try {
      let points = await fetchGraphPoints(
        requestEventKey,
        requestRank,
        requestTimestamp ?? undefined,
        selectedRankingContext
      );
      if (!isCurrentRequest()) return;
      if (requestTimestamp && points.length < 2) {
        points = await fetchGraphPoints(
          requestEventKey,
          requestRank,
          undefined,
          selectedRankingContext
        );
        if (!isCurrentRequest()) return;
        graphMode = "trend";
      }
      graphPoints = points;
      graphStatus = points.length ? "available" : "empty";
    } catch {
      if (!isCurrentRequest()) return;
      graphStatus = "error";
    }
  };
  const returnToLatest = (): void => {
    snapshotRequestToken += 1;
    if (snapshotTimer) clearTimeout(snapshotTimer);
    snapshotTimer = undefined;
    snapshotRankings = null;
    snapshotTimestamp = null;
    snapshotStatus = "idle";
    timePointIndex = Math.max(timePoints.length - 1, 0);
    if (typeof window === "undefined") return;
    const url = new URL(window.location.href);
    if (!url.searchParams.has("snapshot")) return;
    url.searchParams.delete("snapshot");
    goto(url, { shallow: true, replace: true });
  };
  const resetTimeTravel = (): void => {
    timePointsRequestToken += 1;
    snapshotRequestToken += 1;
    if (snapshotTimer) clearTimeout(snapshotTimer);
    returnToLatest();
    timePoints = [];
    timePointIndex = 0;
    timePointsStatus = "idle";
  };
  const toggleTimeTravel = (): void => {
    if (isTimeTravelActive) {
      isTimeTravelActive = false;
      resetTimeTravel();
      return;
    }
    isTimeTravelActive = true;
    resetTimeTravel();
    void loadTimePoints(eventKey);
  };
  const loadTimePoints = async (requestEventKey: number | null): Promise<void> => {
    const requestToken = ++timePointsRequestToken;
    if (typeof window === "undefined" || !isTimeTravelActive || requestEventKey === null) {
      timePointsStatus = "idle";
      return;
    }
    timePointsStatus = "loading";
    try {
      const { payload } = await fetchJsonWithDeadline<{
        status?: string;
        timePoints?: unknown;
      }>(endpoint("time", { eventId: String(requestEventKey) }));
      if (
        requestToken !== timePointsRequestToken ||
        !isTimeTravelActive ||
        eventKey !== requestEventKey
      )
        return;
      timePoints =
        payload.status === "available" && Array.isArray(payload.timePoints)
          ? payload.timePoints.filter((point): point is string => typeof point === "string")
          : [];
      timePointIndex = Math.max(timePoints.length - 1, 0);
      timePointsStatus =
        payload.status === "available"
          ? timePoints.length
            ? "available"
            : "unavailable"
          : isTimeTravelStatus(payload.status)
            ? payload.status
            : "invalid-data";
    } catch {
      if (
        requestToken !== timePointsRequestToken ||
        !isTimeTravelActive ||
        eventKey !== requestEventKey
      )
        return;
      timePoints = [];
      timePointsStatus = "network-error";
    }
  };
  const loadSnapshot = async (timestamp: string): Promise<void> => {
    if (!isTimeTravelActive || eventKey === null) return;
    const requestToken = ++snapshotRequestToken;
    const requestEventKey = eventKey;
    snapshotStatus = "loading";
    try {
      const { payload } = await fetchJsonWithDeadline<{
        status?: string;
        rankings?: EventTrackerResult["rankings"];
      }>(endpoint("snapshot", { eventId: String(requestEventKey), timestamp }));
      if (
        requestToken !== snapshotRequestToken ||
        !isTimeTravelActive ||
        eventKey !== requestEventKey
      )
        return;
      if (payload.status !== "available" || !Array.isArray(payload.rankings)) {
        snapshotStatus = isTimeTravelStatus(payload.status) ? payload.status : "invalid-data";
        return;
      }
      snapshotRankings = payload.rankings;
      snapshotTimestamp = timestamp;
      snapshotStatus = "idle";
      goalResult = null;
    } catch {
      if (
        requestToken !== snapshotRequestToken ||
        !isTimeTravelActive ||
        eventKey !== requestEventKey
      )
        return;
      snapshotStatus = "network-error";
    }
  };
  const queueSnapshot = (timestamp: string): void => {
    if (!isTimeTravelActive) return;
    if (snapshotTimer) clearTimeout(snapshotTimer);
    snapshotTimer = setTimeout(() => void loadSnapshot(timestamp), 200);
  };
  const selectTimePoint = (index: number): void => {
    const timestamp = timePoints[index];
    if (!timestamp) return;
    timePointIndex = index;
    if (index === timePoints.length - 1) {
      snapshotRequestToken += 1;
      if (snapshotTimer) clearTimeout(snapshotTimer);
      returnToLatest();
      return;
    }
    queueSnapshot(timestamp);
  };
  const shareTracker = async (): Promise<void> => {
    if (shareMessageTimer) clearTimeout(shareMessageTimer);
    shareMessageTimer = undefined;
    const url = new URL(window.location.href);
    if (snapshotTimestamp) url.searchParams.set("snapshot", snapshotTimestamp);
    else url.searchParams.delete("snapshot");
    const canonicalUrl = url.toString();
    try {
      await navigator.clipboard.writeText(canonicalUrl);
      shareMessage = translate("tracker.linkCopied");
    } catch {
      shareMessage = canonicalUrl;
    }
    shareMessageTimer = setTimeout(() => {
      shareMessage = "";
      shareMessageTimer = undefined;
    }, 3000);
  };
  const resetGoalResult = (): void => {
    goalResult = null;
  };
  const openGoalCalculator = (): void => {
    resetGoalResult();
    if (!goalRankOptions.some((row) => row.ladderRank === goalTargetRank)) {
      goalTargetRank = goalRankOptions[0]?.ladderRank ?? null;
    }
    isGoalDialogOpen = true;
  };
  const closeGoalCalculator = (): void => {
    isGoalDialogOpen = false;
  };
  const handleGoalTargetRankChange = (value: string): void => {
    const rank = Number(value);
    goalTargetRank = Number.isSafeInteger(rank) && rank > 0 ? rank : null;
    resetGoalResult();
  };
  // Number fields arrive as text from the kit TextField; empty or invalid input is null.
  const parseGoalNumber = (value: unknown): number | null => {
    if (value === null || value === undefined || value === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  };
  const submitGoal = (event: SubmitEvent): void => {
    event.preventDefault();
    goalResult = calculateTrackerGoalPlan({
      latestDataAt: goalLineCapturedAt,
      deadlineAt: goalDeadlineAt,
      player: { currentScore: goalCurrentScore },
      target: {
        score: goalLineRow?.score ?? null,
        rate: goalLineRow?.speedPerHour ?? null
      },
      safetyMarginPoints: goalSafetyMarginPoints,
      availablePlayHours: goalAvailablePlayHours
    });
  };
  const formatNextFetch = (seconds: number): string => {
    const format = new Intl.RelativeTimeFormat(text.locale, { numeric: "auto" });
    return seconds >= 60
      ? format.format(Math.round(seconds / 60), "minute")
      : format.format(seconds, "second");
  };
  const exportRankings = async (): Promise<void> => {
    exportStatus = "preparing";
    try {
      const { createTrackerExportWorkbookBlob } = await import("#tools/lib/tracker-export.js");
      const scope = activeRankingContext
        ? interpolate("tracker.chapter", { number: activeRankingContext.chapterNo })
        : translate("tracker.eventRankings");
      const blob = await createTrackerExportWorkbookBlob(
        availableRankingRows.map((row) => ({
          scope,
          rank: row.ladderRank,
          player: row.ranking?.userName ?? null,
          userId: row.ranking?.userId ?? null,
          score: row.score,
          speedPerHour: row.speedPerHour === null ? null : Math.round(row.speedPerHour),
          reward: selectRewardHonor(row.reward).label ?? null,
          capturedAt: row.ranking?.timestamp ?? null
        })),
        { sheetName: scope }
      );
      if (!blob) {
        exportStatus = "empty";
        return;
      }
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = `event-tracker-${data.region}-${eventKey ?? "live"}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(href), 0);
      exportStatus = "idle";
    } catch {
      exportStatus = "failed";
    }
  };
  onMount(() => {
    hasMounted = true;
    if (new URLSearchParams(window.location.search).get("snapshot")) isTimeTravelActive = true;
    const clock = window.setInterval(() => (now = Date.now()), 1000);
    return () => {
      window.clearInterval(clock);
      if (snapshotTimer) clearTimeout(snapshotTimer);
      if (eventSearchTimer !== undefined) window.clearTimeout(eventSearchTimer);
      if (shareMessageTimer) clearTimeout(shareMessageTimer);
      if (refreshTimer) clearTimeout(refreshTimer);
    };
  });
  $effect(() => {
    if (typeof window !== "undefined") {
      const requestEventKey = eventKey;
      if (observedEventKey === requestEventKey) return;
      observedEventKey = requestEventKey;
      const urlSnapshot = new URLSearchParams(window.location.search).get("snapshot");
      timePointsRequestToken += 1;
      snapshotRequestToken += 1;
      graphRequestToken += 1;
      if (snapshotTimer) clearTimeout(snapshotTimer);
      timePoints = [];
      timePointIndex = 0;
      goalResult = null;
      if (urlSnapshot) {
        // The time is shown only with the rankings it belongs to, once they have loaded.
        isTimeTravelActive = true;
        snapshotRankings = null;
        snapshotTimestamp = null;
        snapshotStatus = "idle";
      } else {
        returnToLatest();
      }
      selectedRow = null;
      selectedRankingContext = null;
      graphPoints = [];
      graphStatus = "idle";
      graphIdentity = null;
      if (isTimeTravelActive) {
        void loadTimePoints(requestEventKey);
        if (urlSnapshot && requestEventKey !== null) void loadSnapshot(urlSnapshot);
      }
    }
  });
  $effect(() => {
    if (
      !isEventPickerFocused &&
      queryEventId === null &&
      trackerResult?.selection.mode === "live" &&
      eventKey !== null &&
      pickerValue !== ""
    ) {
      eventQuery = pickerValue;
    }
  });
  $effect(() => {
    let cancelled = false;
    const requestIdentity = trackerIdentity;
    const selectionChanged =
      trackerRequestIdentity !== null && trackerRequestIdentity !== requestIdentity;
    if (selectionChanged) {
      trackerResult = null;
      trackerPageReady = null;
      catalog = null;
      eventSearchRequestToken += 1;
      eventSearchEvents = [];
      eventSearchStatus = "idle";
      if (eventSearchTimer !== undefined) window.clearTimeout(eventSearchTimer);
      eventSearchTimer = undefined;
      rewards = null;
      chapters = null;
      selectedChapterId = null;
      selectedRankingTab = "event";
      selectedChapterRows = [];
      goalResult = null;
    }
    trackerRequestIdentity = requestIdentity;
    void extendedData.trackerReady?.then(
      (value) => {
        if (cancelled || trackerRequestIdentity !== requestIdentity) return;
        trackerResult = value.trackerResult;
        catalog = value.catalog;
        trackerPageReady = value;
      },
      () => {
        if (cancelled || trackerRequestIdentity !== requestIdentity) return;
        trackerResult = createTrackerNetworkFailure();
        catalog = createCatalogNetworkFailure();
        trackerPageReady = {
          catalog,
          trackerResult,
          resolvedEventId: null
        };
      }
    );
    void extendedData.rewards?.then((value) => {
      if (!cancelled && trackerRequestIdentity === requestIdentity) rewards = value;
    });
    void extendedData.chapters?.then((value) => {
      if (!cancelled && trackerRequestIdentity === requestIdentity) chapters = value;
    });
    void extendedData.prediction?.then(
      (value) => {
        if (!cancelled && trackerRequestIdentity === requestIdentity) prediction = value;
      },
      () => {}
    );
    return () => (cancelled = true);
  });
  $effect(() => {
    let cancelled = false;
    void Promise.resolve(extendedData.isWorldBloom).then((value) => {
      if (!cancelled) isWorldBloom = value === true;
    });
    return () => {
      cancelled = true;
    };
  });
  $effect(() => {
    if (nextRefreshAt === null) {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = undefined;
      refreshedDeadline = null;
      return;
    }
    if (isRefreshing) {
      if (refreshTimer) clearTimeout(refreshTimer);
      refreshTimer = undefined;
      refreshedDeadline = null;
      return;
    }
    if (nextRefreshAt === refreshedDeadline) return;
    if (refreshTimer) clearTimeout(refreshTimer);
    refreshedDeadline = nextRefreshAt;
    refreshTimer = window.setTimeout(
      () => {
        refreshTimer = undefined;
        refreshedDeadline = null;
        void refresh();
      },
      Math.max(0, nextRefreshAt - Date.now())
    );
  });
  $effect(() => {
    const chapter = selectedChapter;
    const selectedLadder = ladder;
    const requestToken = ++chapterRequestToken;
    selectedChapterRows = [];
    if (!chapter) return;
    const requestEventKey = eventKey;
    const requestChapterId = chapter.chapter.id;
    queueMicrotask(() => {
      if (
        requestToken !== chapterRequestToken ||
        eventKey !== requestEventKey ||
        selectedChapter?.chapter.id !== requestChapterId
      )
        return;
      selectedChapterRows = createChapterRows(chapter.result.rankings, selectedLadder);
    });
  });
</script>

{#snippet rewardHonorMedia(reward: SharedEventRewardRangeResponse | null)}
  {@const honor = getRewardHonorMedia(reward)}
  {#if honor}
    <span class="tracker-reward-degree" aria-hidden="true">
      <ComposedHonorDegree
        {honor}
        region={data.region}
        resolveAsset={resolveHonorAsset}
        slot="main"
        size="S"
        decorative
        label={formatRewardRange(reward)}
        class="block h-auto! w-full!"
      />
    </span>
  {/if}
{/snippet}

{#snippet rankCell(row: TrackerRow<SharedEventRewardRangeResponse>)}
  {#if hasRewardHonorMedia(row.reward)}
    {@render rewardHonorMedia(row.reward)}
    <span class="sr-only">#{formatNumber(row.ladderRank)} · {formatRewardRange(row.reward)}</span>
  {:else}
    <span class="cv-body1"># {formatNumber(row.ladderRank)}</span>
  {/if}
{/snippet}

{#snippet expandButton(row: TrackerRow<SharedEventRewardRangeResponse>, open: boolean)}
  <button
    class="cv-icon-button cv-icon-button--small"
    type="button"
    aria-expanded={open}
    aria-label={interpolate("tracker.openRankDetailsAndTrend", { rank: row.ladderRank })}
    onclick={() => openDetails(row, activeRankingContext)}
  >
    <Icon icon={open ? "mdi:chevron-up" : "mdi:chevron-down"} aria-hidden="true" />
  </button>
{/snippet}

{#snippet leaderAvatar(leaderCard: TrackerLeaderCard | null | undefined)}
  {@const art = getCardArt(leaderCard)}
  {#if leaderCard && art}
    <CardThumbnail
      src={getLeaderCardAssetURL("thumbnail", art.assetBundleName, leaderCard.trained, "jp")}
      fallbackSrc={getLeaderCardFallbackURL("thumbnail", art.assetBundleName, leaderCard.trained)}
      composedSrc={getClassicComposedCardThumbnailURL(art, data.region, leaderCard.trained)}
      alt=""
      trained={leaderCard.trained}
      attr={art.attr}
      rarityType={art.rarityType}
      rarityCount={resolveCardRarityCount(art.rarityType)}
      maxSize={null}
      containerClass="tracker-avatar"
      imageClass={TRACKER_ART_FILL_CLASS}
    />
  {:else}
    <span class="tracker-avatar" aria-hidden="true"></span>
  {/if}
{/snippet}

{#snippet rowDetails(row: TrackerRow<SharedEventRewardRangeResponse>)}
  <div class="tracker-details">
    <div class="tracker-details-player">
      {#if row.ranking?.leaderCard}
        {@const leaderCard = row.ranking.leaderCard}
        {@const art = getCardArt(leaderCard)}
        {@const stats = [
          leaderCard.level === null
            ? null
            : interpolate("tracker.cardLevel", { level: leaderCard.level }),
          leaderCard.masterRank > 0
            ? interpolate("tracker.masterRank", { rank: leaderCard.masterRank })
            : null
        ].filter((label) => label !== null)}
        <span class="tracker-profile-art">
          {#if art}
            <CardThumbnail
              src={getLeaderCardAssetURL(
                "member-small",
                art.assetBundleName,
                leaderCard.trained,
                "jp"
              )}
              fallbackSrc={getLeaderCardFallbackURL(
                "member-small",
                art.assetBundleName,
                leaderCard.trained
              )}
              alt={art.prefix ?? ""}
              trained={leaderCard.trained}
              showFrame={false}
              showIcons={false}
              loadMode="immediate"
              maxSize={null}
              containerClass="tracker-profile-card"
              imageClass={TRACKER_ART_FILL_CLASS}
            />
            <!-- The game's profile card overlays in the art's own 940×530 frame. -->
            <svg
              class="tracker-profile-stats"
              viewBox="0 0 940 530"
              role={stats.length > 0 ? "img" : undefined}
              aria-label={stats.length > 0 ? stats.join(", ") : undefined}
              aria-hidden={stats.length > 0 ? undefined : "true"}
            >
              {#if leaderCard.level !== null}
                <!-- Not part of the game's profile card: a level bar, drawn under the frame. -->
                <rect x="0" y="448" width="940" height="82" fill="black" fill-opacity="0.6"></rect>
                <text x="100" y="506" font-size="50" font-weight="600" fill="white"
                  >{interpolate("tracker.cardLevel", { level: leaderCard.level })}</text
                >
              {/if}
              {#each profileCardLayers(art, leaderCard) as layer (layer.name)}
                <image
                  href={layer.href}
                  x={layer.x}
                  y={layer.y}
                  width={layer.width}
                  height={layer.height}
                  preserveAspectRatio="none"
                ></image>
              {/each}
            </svg>
          {:else}
            <span class="tracker-profile-card" aria-hidden="true"></span>
          {/if}
        </span>
      {/if}
      <div class="min-w-0 flex-1">
        <p class="cv-subtitle1 cv-bold">
          {activeGraphPoint?.userName ??
            row.ranking?.userName ??
            row.ranking?.userId ??
            translate("shared.status.notAvailable")}
        </p>
        {#if (row.ranking?.profileHonors?.length ?? 0) > 0}
          <div
            class="tracker-profile-titles"
            role="group"
            aria-label={translate("tracker.playerTitles")}
          >
            {#if profileHonorStatus === "error"}
              <span class="cv-body2 cv-color-error" role="alert"
                >{translate("tracker.playerTitlesError")}</span
              >
              <button
                class="cv-button cv-button--outlined cv-button--small"
                type="button"
                onclick={() => loadProfileHonors()}>{translate("shared.action.retry")}</button
              >
            {:else if profileHonorStatus === "available"}
              {#each profileHonorDegrees as title (title.seq)}
                <span class="tracker-profile-title" class:is-main={title.slot === "main"}>
                  <ComposedHonorDegree
                    honor={title.degree}
                    region={data.region}
                    resolveAsset={resolveHonorAsset}
                    slot={title.slot}
                    size="M"
                    label={title.name ?? translate("tracker.playerTitle")}
                    class="block h-auto! w-full!"
                  />
                </span>
              {/each}
            {:else}
              {#each row.ranking?.profileHonors ?? [] as title (title.seq)}
                <span
                  class="tracker-profile-title cv-skeleton cv-skeleton--rectangular"
                  class:is-main={title.seq === 1}
                  aria-hidden="true"
                ></span>
              {/each}
            {/if}
          </div>
        {/if}
      </div>
    </div>
    <div class="cv-grid-out tracker-details-grid">
      <div class="cv-grid-out-row">
        <span class="cv-grid-out-label">{translate("tracker.degree")}</span>
        <span class="cv-grid-out-value">{formatRewardRange(row.reward)}</span>
      </div>
      <div class="cv-grid-out-row">
        <span class="cv-grid-out-label">{translate("tracker.classic.score")}</span>
        <span class="cv-grid-out-value">{formatNumber(activeGraphPoint?.score ?? row.score)}</span>
      </div>
      <div class="cv-grid-out-row">
        <span class="cv-grid-out-label">{translate("tracker.classic.speedPerHour")}</span>
        <span class="cv-grid-out-value">{formatSpeed(row.speedPerHour)}</span>
      </div>
      <div class="cv-grid-out-row">
        <span class="cv-grid-out-label">{translate("tracker.recentRate1h")}</span>
        <span class="cv-grid-out-value">{formatSpeed(recentRates.oneHour)}</span>
      </div>
      <div class="cv-grid-out-row">
        <span class="cv-grid-out-label">{translate("tracker.recentRate3h")}</span>
        <span class="cv-grid-out-value">{formatSpeed(recentRates.threeHours)}</span>
      </div>
      <div class="cv-grid-out-row">
        <span class="cv-grid-out-label">{translate("tracker.capturedAt")}</span>
        <span class="cv-grid-out-value"
          >{formatTimestamp(activeGraphPoint?.timestamp ?? row.ranking?.timestamp)}</span
        >
      </div>
    </div>
    <div class="tracker-graph-region" aria-live="polite">
      {#if graphStatus === "loading"}
        <div role="status" class="flex items-center gap-2 py-4">
          <svg class="cv-circular-progress" viewBox="22 22 44 44" aria-hidden="true"
            ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
          >
          <span class="cv-body2 cv-text-secondary">{translate("tracker.graphLoading")}</span>
        </div>
      {:else if graphStatus === "available"}
        <h3 class="cv-h6">
          {translate("tracker.classic.dataGraph")} · {graphMode === "trend"
            ? translate("tracker.graphTrend")
            : translate("tracker.graphSnapshot")}
        </h3>
        <div class="cv-paper cv-paper--outlined tracker-graph-paper">
          <RankingHistoryChart
            points={graphPoints}
            rank={row.ladderRank}
            bind:activePoint={activeGraphPoint}
            locale={text.locale}
            scoreLabel={translate("tracker.classic.score")}
            timeLabel={translate("tracker.capturedAt")}
            nameChangeLabel={translate("tracker.nameChange")}
            nameChangeLegend={translate("tracker.nameChangeLegend")}
            ariaLabel={interpolate("tracker.graphAriaLabel", { rank: row.ladderRank })}
          />
        </div>
        <div class="cv-table-container cv-paper cv-paper--outlined tracker-speed-table">
          <table class="cv-table cv-table--small hidden md:table">
            <thead>
              <tr>
                <th>{translate("tracker.classic.ranking")}</th>
                <th class="cv-cell--center">{translate("tracker.classic.speedAllTime")}</th>
                <th class="cv-cell--center">{translate("tracker.classic.speedLast24h")}</th>
                <th class="cv-cell--center">{translate("tracker.classic.speedLast1h")}</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>T{row.ladderRank}</td>
                <td class="cv-cell--center">{formatSpeedTableValue(graphSpeeds.allTime)}</td>
                <td class="cv-cell--center">{formatSpeedTableValue(graphSpeeds.last24h)}</td>
                <td class="cv-cell--center">{formatSpeedTableValue(graphSpeeds.last1h)}</td>
              </tr>
            </tbody>
          </table>
          <table class="cv-table cv-table--small md:hidden">
            <tbody>
              <tr>
                <th scope="row">{translate("tracker.classic.speedAllTime")}</th>
                <td class="cv-cell--center">{formatSpeedTableValue(graphSpeeds.allTime)}</td>
              </tr>
              <tr>
                <th scope="row">{translate("tracker.classic.speedLast24h")}</th>
                <td class="cv-cell--center">{formatSpeedTableValue(graphSpeeds.last24h)}</td>
              </tr>
              <tr>
                <th scope="row">{translate("tracker.classic.speedLast1h")}</th>
                <td class="cv-cell--center">{formatSpeedTableValue(graphSpeeds.last1h)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      {:else if graphStatus === "error"}
        <div class="cv-alert cv-alert--error my-2" role="alert">
          <span class="cv-alert__message">{translate("tracker.graphError")}</span>
          <span class="cv-alert__action">
            <button class="cv-button cv-button--small" type="button" onclick={() => openGraph()}
              >{translate("shared.action.retry")}</button
            >
          </span>
        </div>
      {:else if graphStatus === "empty"}
        <p class="cv-body2 cv-text-secondary py-2">{translate("tracker.graphUnavailable")}</p>
      {/if}
    </div>
  </div>
{/snippet}

{#snippet rankingTable(
  rowsToShow: readonly TrackerRow<SharedEventRewardRangeResponse>[],
  loading: boolean
)}
  <div class="cv-table-container cv-paper cv-elevation-1 hidden md:block">
    <table class="cv-table cv-table--small">
      <thead>
        <tr>
          <th class="cv-cell--checkbox"
            ><span class="sr-only">{translate("tracker.viewTrend")}</span></th
          >
          <th class="cv-cell--center">{translate("tracker.classic.ranking")}</th>
          <th class="cv-cell--center">{translate("shared.shell.user")}</th>
          <th class="cv-cell--right">{translate("tracker.classic.score")}</th>
          <th class="cv-cell--right">{translate("tracker.classic.speedPerHour")}</th>
          {#if showPrediction}
            <th class="cv-cell--right">{translate("tracker.classic.prediction")}</th>
          {/if}
          <th class="cv-cell--right">{translate("tracker.gapToAbove")}</th>
        </tr>
      </thead>
      <tbody>
        {#if loading}
          {#each getTrackerRankLadder(ladder) as rank (rank)}
            <tr aria-hidden="true">
              <td class="cv-cell--checkbox"></td>
              <td><span class="cv-skeleton cv-skeleton--text block w-16"></span></td>
              <td><span class="cv-skeleton cv-skeleton--text block w-32"></span></td>
              <td><span class="cv-skeleton cv-skeleton--text ms-auto block w-20"></span></td>
              <td><span class="cv-skeleton cv-skeleton--text ms-auto block w-16"></span></td>
              {#if showPrediction}
                <td><span class="cv-skeleton cv-skeleton--text ms-auto block w-20"></span></td>
              {/if}
              <td><span class="cv-skeleton cv-skeleton--text ms-auto block w-16"></span></td>
            </tr>
          {/each}
        {:else}
          {#each rowsToShow as row, index (row.ladderRank)}
            {@const gap = rankGaps[index]}
            {@const open = isRowOpen(row, activeRankingContext)}
            <tr
              class="tracker-row"
              onclick={(event) => handleRankingRowClick(event, row, activeRankingContext)}
            >
              <td class="cv-cell--checkbox cv-cell--no-border">{@render expandButton(row, open)}</td
              >
              <th scope="row" class="cv-cell--no-border tracker-rank-cell"
                >{@render rankCell(row)}</th
              >
              <td class="cv-cell--no-border">
                <span class="tracker-user">
                  <span class="cv-body1 tracker-user-name"
                    >{row.ranking?.userName ??
                      row.ranking?.userId ??
                      translate("shared.status.notAvailable")}</span
                  >
                </span>
              </td>
              <td class="cv-cell--right cv-cell--no-border cv-body1 tracker-number-cell"
                >{formatPlainNumber(row.score)}</td
              >
              <td class="cv-cell--right cv-cell--no-border cv-body1 tracker-number-cell"
                >{formatPlainNumber(row.speedPerHour)}</td
              >
              {#if showPrediction}
                <td class="cv-cell--right cv-cell--no-border cv-body1 tracker-number-cell"
                  >{formatPrediction(row.ladderRank)}</td
                >
              {/if}
              <td class="cv-cell--right cv-cell--no-border cv-body2 cv-text-secondary">
                {#if gap}{formatNumber(gap.points)}
                  {interpolate("tracker.gapToRank", { rank: gap.aboveRank })}{:else}—{/if}
              </td>
            </tr>
            <tr>
              <td colspan={showPrediction ? 7 : 6} class="tracker-collapse-cell">
                <Collapse {open} unmountOnExit>
                  {#if open}{@render rowDetails(row)}{/if}
                </Collapse>
              </td>
            </tr>
          {/each}
        {/if}
      </tbody>
    </table>
  </div>
  <div class="grid gap-2 md:hidden">
    {#if loading}
      {#each getTrackerRankLadder(ladder) as rank (rank)}
        <div class="cv-paper cv-elevation-1 h-24 p-2" aria-hidden="true">
          <span class="cv-skeleton cv-skeleton--text block w-1/2"></span>
          <span class="cv-skeleton cv-skeleton--text block w-3/4"></span>
        </div>
      {/each}
    {:else}
      {#each rowsToShow as row (row.ladderRank)}
        {@const open = isRowOpen(row, activeRankingContext)}
        <div>
          <div
            class="cv-paper cv-elevation-1 tracker-mobile-row"
            role="presentation"
            onclick={(event) => handleRankingRowClick(event, row, activeRankingContext)}
          >
            <div class="flex items-center gap-2">
              {@render expandButton(row, open)}
              <span class="cv-body1 flex-1"># {formatNumber(row.ladderRank)}</span>
              <span class="cv-body1">{formatPlainNumber(row.score)} P</span>
            </div>
            <div class="flex items-center gap-2">
              {@render leaderAvatar(row.ranking?.leaderCard)}
              <div class="min-w-0">
                <p class="cv-subtitle1 cv-bold tracker-user-name">
                  {row.ranking?.userName ??
                    row.ranking?.userId ??
                    translate("shared.status.notAvailable")}
                </p>
                <p class="cv-body2 cv-text-secondary">
                  {translate("tracker.classic.speedPerHour")}: {formatPlainNumber(row.speedPerHour)}
                </p>
                {#if showPrediction}
                  <p class="cv-body2 cv-text-secondary">
                    {translate("tracker.classic.prediction")}: {formatPrediction(row.ladderRank)} P
                  </p>
                {/if}
              </div>
            </div>
          </div>
          <Collapse {open} unmountOnExit>
            {#if open}{@render rowDetails(row)}{/if}
          </Collapse>
        </div>
      {/each}
    {/if}
  </div>
{/snippet}

<ClassicPage
  title={translate("shared.nav.eventTracker")}
  documentTitleContext={[translate(`region.${data.region}`)]}
>
  {#if data.regionEvents}
    <Accordion
      bind:expanded={overviewExpanded}
      title={translate("home.regionsOverviewTitle")}
      outlined
      headingLevel={2}
      class="tracker-overview"
    >
      <RegionEventsList
        events={data.regionEvents}
        currentRegion={data.region}
        ticking={overviewExpanded}
      />
    </Accordion>
  {/if}
  <div class="flex flex-wrap items-center gap-2">
    <div class="tracker-event-combobox">
      <TextField
        bind:inputElement={eventPickerInput}
        id="tracker-event-picker"
        size="small"
        fullWidth
        label={translate("tracker.classic.eventName")}
        role="combobox"
        type="text"
        inputmode="search"
        autocomplete="off"
        aria-expanded={isEventPickerOpen}
        aria-controls="tracker-event-options"
        aria-activedescendant={activeEventIndex >= 0
          ? `tracker-event-option-${visibleMatchingEvents[activeEventIndex]?.id}`
          : undefined}
        value={isEventPickerFocused ? eventQuery : pickerValue}
        placeholder={translate("tracker.eventPickerPlaceholder")}
        disabled={isMetadataLoading}
        onfocus={() => {
          isEventPickerFocused = true;
          isEventPickerOpen = eventSearchStatus === "available" && eventQuery.trim().length > 0;
        }}
        oninput={(event: Event) =>
          handleEventPickerInput((event.currentTarget as HTMLInputElement).value)}
        onkeydown={handleEventPickerKeydown}
        onblur={() => {
          isEventPickerFocused = false;
          isEventPickerOpen = false;
          activeEventIndex = -1;
        }}
      >
        {#snippet endAdornment()}
          {#if isEventPickerFocused && eventQuery.length > 0}
            <button
              class="cv-icon-button cv-icon-button--small"
              type="button"
              aria-label={translate("tracker.clearEventSearch")}
              onmousedown={(event) => event.preventDefault()}
              onclick={clearEventSearch}
            >
              <Icon icon="mdi:close" aria-hidden="true" />
            </button>
          {/if}
          <button
            class="cv-icon-button cv-icon-button--small tracker-popup-indicator"
            type="button"
            tabindex="-1"
            aria-hidden="true"
            onmousedown={(event) => event.preventDefault()}
            onclick={() => eventPickerInput?.focus()}
          >
            <Icon icon="mdi:menu-down" aria-hidden="true" />
          </button>
        {/snippet}
      </TextField>
      {#if isEventPickerOpen}
        <ul
          id="tracker-event-options"
          class="cv-menu tracker-event-suggestions"
          role="listbox"
          aria-label={translate("tracker.eventSuggestions")}
        >
          {#if eventSearchStatus === "available" && visibleMatchingEvents.length > 0}
            {#each visibleMatchingEvents as event, index (event.id)}
              <li
                id={`tracker-event-option-${event.id}`}
                class="cv-menu-item"
                role="option"
                aria-selected={eventKey === event.id || activeEventIndex === index}
                tabindex="-1"
                onmousedown={(mouseEvent) => mouseEvent.preventDefault()}
                onclick={() => selectEvent(event)}
                onkeydown={(keyboardEvent) => {
                  if (keyboardEvent.key === "Enter") selectEvent(event);
                }}
              >
                <span class="truncate">{formatEventLabel(event.id, event.name)}</span>
              </li>
            {/each}
          {:else}
            <li
              class="cv-menu-item cv-text-secondary"
              role={eventSearchStatus === "loading" || eventSearchStatus === "available"
                ? "status"
                : "alert"}
              aria-live="polite"
            >
              {eventSearchMessage}
            </li>
          {/if}
        </ul>
      {/if}
    </div>
    <a
      class="cv-button cv-button--contained"
      href={trackerPath}
      aria-disabled={isMetadataLoading || isRefreshing ? "true" : undefined}
      >{translate("tracker.classic.currentEvent")}</a
    >
    {#if currentEventStartsLater && currentEventStartAt !== null}
      <span class="flex flex-col items-start">
        <span class="cv-caption cv-text-secondary"
          >{translate("shared.game.countdown.startsIn")}</span
        >
        {#key currentEventStartAt}
          <Countdown
            to={currentEventStartAt}
            labels={countdownLabels}
            ariaLabel={translate("shared.game.countdown.startsIn")}
          />
        {/key}
      </span>
    {:else if currentEventEndAt !== null}
      {#key currentEventEndAt}
        <Countdown
          to={currentEventEndAt}
          labels={countdownLabels}
          ariaLabel={translate("shared.game.countdown.endsIn")}
        >
          <span class="cv-h4">{translate("tracker.classic.alreadyEnded")}</span>
        </Countdown>
      {/key}
    {/if}
  </div>
  {#if !isMetadataLoading}
    <div class="tracker-event-summary">
      <span class="tracker-event-banner">
        <EventBanner src={eventBannerUrl} />
      </span>
      <div class="min-w-0">
        {#if selectedEvent?.name}
          <div data-i18n-keep="">
            <ContentTrans
              as="p"
              variant="subtitle1"
              class="cv-bold"
              original={selectedEvent.name}
              contentKey={`event_name:${selectedEvent.id}`}
            />
          </div>
        {:else}
          <p class="cv-subtitle1 cv-bold">
            {eventKey === null ? translate("shared.status.notAvailable") : `#${eventKey}`}
          </p>
        {/if}
        <p class="cv-body2 cv-text-secondary">{eventMeta} · {activityLabel}</p>
        {#if contentSiteEventHref}
          <a class="cv-link cv-body2" href={contentSiteEventHref}
            >{translate("shared.action.viewEvent")}</a
          >
        {/if}
      </div>
    </div>
  {/if}
</ClassicPage>

{#snippet rankingProgress()}
  {#if isTrackerLoading || rankingLoading}
    <svg
      class="cv-circular-progress tracker-header-progress"
      viewBox="22 22 44 44"
      role="status"
      aria-label={translate("tracker.loading")}
      ><circle cx="44" cy="44" r="20.2" fill="none" stroke-width="3.6"></circle></svg
    >
  {/if}
{/snippet}

<ClassicSection title={translate("tracker.classic.ranking")} titleExtra={rankingProgress}>
  <div aria-live="polite">
    {#if isInvalidSelection}
      <div class="cv-alert cv-alert--warning" role="alert">
        <span class="cv-alert__message">{translate("tracker.eventIdInvalid")}</span>
        <span class="cv-alert__action"
          ><a class="cv-button cv-button--small" href={trackerPath}
            >{translate("tracker.goToCurrentEvent")}</a
          ></span
        >
      </div>
    {:else if !isTrackerLoading && trackerStatus !== "available"}
      <div class="cv-alert cv-alert--error" role="alert">
        <span class="cv-alert__message">{translate(rankingErrorKey)}</span>
        <span class="cv-alert__action">
          <button
            class="cv-button cv-button--small"
            type="button"
            onclick={refresh}
            disabled={isRefreshing}>{translate("shared.action.retry")}</button
          >
        </span>
      </div>
    {:else}
      {#if isWorldBloom}
        <div class="cv-paper-container mb-2">
          {#if chapters === null}
            <div class="flex gap-4 px-4 py-3" aria-hidden="true">
              <span class="cv-skeleton cv-skeleton--text block w-28"></span>
              <span class="cv-skeleton cv-skeleton--text block w-24"></span>
              <span class="cv-skeleton cv-skeleton--text block w-24"></span>
            </div>
          {:else}
            <Tabs
              tabs={rankingTabs}
              value={selectedRankingTab === "event" ? "event" : String(selectedRankingTab)}
              onchange={(value) => selectRankingTab(value === "event" ? "event" : Number(value))}
              idPrefix="tracker-ranking"
              variant="scrollable"
              ariaLabel={translate("tracker.rankingWorkspace")}
            />
          {/if}
        </div>
      {/if}
      <div
        id={isWorldBloom
          ? `tracker-ranking-panel-${selectedRankingTab === "event" ? "event" : selectedRankingTab}`
          : undefined}
        role={isWorldBloom ? "tabpanel" : undefined}
      >
        {#if isWorldBloom && selectedRankingTab !== "event" && selectedChapter}
          <p class="cv-body2 cv-text-secondary">
            {chapterCountdown?.mode === "starts"
              ? translate("tracker.classic.chapterNotStarted")
              : chapterCountdown?.mode === "ends"
                ? `${translate("shared.game.countdown.endsIn")} ${chapterCountdown.values.days > 0 ? `${chapterCountdown.values.days}${translate("shared.time.day")} ` : ""}${String(chapterCountdown.values.hours).padStart(2, "0")}${translate("shared.time.hour")} ${String(chapterCountdown.values.minutes).padStart(2, "0")}${translate("shared.time.minute")}`
                : translate("tracker.chapterEnded")}
          </p>
        {/if}
        <p class="cv-h6">
          {translate("tracker.classic.realtime")}
          {#if trackerResult}
            {formatRealtime(snapshotTimestamp ?? chapterCapturedAt ?? trackerResult.loadedAt)}
          {:else}
            <span class="cv-skeleton cv-skeleton--text inline-block w-40 align-middle"></span>
          {/if}
        </p>
        {#if nextRefreshSeconds !== null && snapshotTimestamp === null}
          <p class="cv-body2 cv-text-secondary">
            {translate("tracker.classic.nextFetch")}: {formatNextFetch(nextRefreshSeconds)}
          </p>
        {/if}
        {#if eventPrediction}
          <p class="cv-body2 cv-text-secondary">
            {translate("tracker.classic.predictionAt")}: {formatRealtime(
              eventPrediction.predictedAt
            )}
          </p>
        {/if}
        <div class="cv-form-group cv-form-group--row">
          <Switch
            checked={ladder === "full"}
            label={translate("tracker.classic.showAllRank")}
            onchange={(checked) => (ladder = checked ? "full" : "critical")}
          />
          <Switch
            checked={isTimeTravelActive}
            label={translate("tracker.classic.timeTravel")}
            disabled={timePointsStatus === "loading" || isTrackerLoading}
            onchange={toggleTimeTravel}
          />
        </div>
        {#if isTimeTravelActive}
          <div id="tracker-time-travel-controls" class="tracker-time-travel">
            {#if timePointsStatus === "available"}
              <input
                class="cv-slider w-full"
                type="range"
                min="0"
                max={timePoints.length - 1}
                step="1"
                value={timePointIndex}
                aria-label={translate("tracker.rankingSnapshotTime")}
                aria-valuetext={selectedTimePoint ? formatTimestamp(selectedTimePoint) : undefined}
                oninput={(event) => (timePointIndex = Number(event.currentTarget.value))}
                onchange={(event) => selectTimePoint(Number(event.currentTarget.value))}
              />
              <p class="cv-body2 cv-text-secondary">
                {selectedTimePoint
                  ? formatTimestamp(selectedTimePoint)
                  : ""}{#if timePointIndex === timePoints.length - 1}
                  · {translate("tracker.latest")}{/if}
                {#if selectedTimePointGroup}· {formatActivityDay(selectedTimePointGroup)}{/if}
              </p>
            {:else if timePointsStatus === "idle" || timePointsStatus === "loading"}
              <span class="cv-skeleton cv-skeleton--text block w-full" role="status"
                ><span class="sr-only">{translate("tracker.snapshotLoading")}</span></span
              >
            {:else}
              <p
                class="cv-body2 cv-text-secondary"
                role={timePointsStatus === "unavailable" ? undefined : "alert"}
              >
                {timeTravelMessage(timePointsStatus, "timePoint")}
              </p>
            {/if}
            {#if snapshotTimestamp}
              <div class="tracker-snapshot-banner">
                <span class="cv-body2"
                  >{interpolate("tracker.snapshotAt", {
                    time: formatTimestamp(snapshotTimestamp)
                  })}</span
                >
                <button
                  class="cv-button cv-button--outlined cv-button--small"
                  type="button"
                  onclick={returnToLatest}>{translate("tracker.backToLatestRankings")}</button
                >
              </div>
            {/if}
            {#if snapshotStatus !== "idle" && snapshotStatus !== "loading"}
              <p
                class="cv-body2 cv-color-error"
                role={snapshotStatus === "unavailable" ? undefined : "alert"}
              >
                {timeTravelMessage(snapshotStatus, "snapshot")}
              </p>
            {/if}
          </div>
        {/if}
        <div class="tracker-actions">
          <button
            class="cv-button cv-button--outlined cv-button--small"
            type="button"
            aria-haspopup="dialog"
            onclick={openGoalCalculator}>{translate("tracker.openGoalCalculator")}</button
          >
          <button
            class="cv-button cv-button--outlined cv-button--small"
            type="button"
            onclick={refresh}
            disabled={isRefreshing || isHistoricalEvent}
            >{isRefreshing
              ? translate("tracker.refreshing")
              : translate("tracker.refreshRankings")}</button
          >
          <button
            class="cv-button cv-button--outlined cv-button--small"
            type="button"
            onclick={exportRankings}
            disabled={exportStatus === "preparing" || isTrackerLoading}
            >{exportStatus === "preparing"
              ? translate("tracker.preparingExport")
              : translate("tracker.downloadXlsx")}</button
          >
          <button
            class="cv-button cv-button--outlined cv-button--small"
            type="button"
            onclick={shareTracker}>{translate("tracker.share")}</button
          >
          {#if shareMessage.trim()}
            <span class="cv-body2 cv-text-secondary" role="status">{shareMessage}</span>
          {/if}
          {#if exportStatus === "failed" || exportStatus === "empty"}
            <span class="cv-body2 cv-color-error" role="alert"
              >{exportStatus === "failed"
                ? translate("tracker.exportFailed")
                : translate("tracker.exportNoRows")}</span
            >
          {/if}
        </div>
        {#if !isTrackerLoading && availableRankingRows.length === 0 && !rankingLoading}
          <p class="cv-body2 cv-text-secondary py-2">
            {selectedRankingTab === "event"
              ? translate("tracker.empty")
              : translate("tracker.chapterEmpty")}
          </p>
        {:else}
          {#if showPrediction && availableRankingRows.length > 0}
            <div class="cv-alert cv-alert--info my-2" role="note">
              <span class="cv-alert__icon"><Icon icon="mdi:information-outline" /></span>
              <div class="cv-alert__message">{translate("tracker.classic.predictionNote")}</div>
            </div>
          {/if}
          {@render rankingTable(availableRankingRows, isTrackerLoading || isMetadataLoading)}
        {/if}
      </div>
    {/if}
  </div>
</ClassicSection>

<Dialog
  bind:open={isGoalDialogOpen}
  title={translate("tracker.goalCalculator")}
  maxWidth="sm"
  fullWidth
>
  <form id="tracker-goal-form" class="grid gap-3" onsubmit={submitGoal}>
    <p class="cv-dialog-content-text cv-body2">{translate("tracker.goalDisclaimer")}</p>
    <TextField
      id="tracker-goal-current-score"
      label={translate("tracker.goalCurrentScore")}
      type="number"
      min="0"
      step="1"
      required
      fullWidth
      value={goalCurrentScore ?? ""}
      oninput={(event: Event) => {
        goalCurrentScore = parseGoalNumber((event.currentTarget as HTMLInputElement).value);
        resetGoalResult();
      }}
    />
    <Select
      id="tracker-goal-rank"
      label={translate("tracker.goalTargetRank")}
      fullWidth
      value={goalTargetRank === null ? "" : String(goalTargetRank)}
      placeholder={goalRankOptions.length > 0
        ? translate("tracker.goalChooseRank")
        : translate("tracker.goalRankUnavailable")}
      options={goalRankOptions.map((row) => ({
        value: String(row.ladderRank),
        label: `#${formatNumber(row.ladderRank)} · ${formatNumber(row.score)}`
      }))}
      onchange={handleGoalTargetRankChange}
    />
    <TextField
      id="tracker-goal-safety-margin"
      label={translate("tracker.goalSafetyMargin")}
      type="number"
      min="0"
      step="1"
      required
      fullWidth
      value={goalSafetyMarginPoints ?? ""}
      oninput={(event: Event) => {
        goalSafetyMarginPoints = parseGoalNumber((event.currentTarget as HTMLInputElement).value);
        resetGoalResult();
      }}
    />
    <TextField
      id="tracker-goal-play-hours"
      label={translate("tracker.goalAvailablePlayHours")}
      type="number"
      min="0"
      step="0.25"
      fullWidth
      value={goalAvailablePlayHours ?? ""}
      oninput={(event: Event) => {
        goalAvailablePlayHours = parseGoalNumber((event.currentTarget as HTMLInputElement).value);
        resetGoalResult();
      }}
    />
    <TextField
      id="tracker-goal-deadline"
      label={translate("tracker.goalDeadline")}
      type="text"
      readonly
      fullWidth
      value={goalDeadlineAt === null
        ? translate("shared.status.notAvailable")
        : formatTimestamp(goalDeadlineAt)}
    />
    {#if !goalCanUseLiveData}
      <div class="cv-alert cv-alert--warning" role="alert">
        <span class="cv-alert__message">{translate("tracker.goalLiveDataUnavailable")}</span>
      </div>
    {:else if !goalHasTargetRate}
      <div class="cv-alert cv-alert--warning" role="alert">
        <span class="cv-alert__message">{translate("tracker.goalRateUnavailable")}</span>
      </div>
    {/if}
    {#if goalResult}
      <section aria-live="polite">
        {#if goalResult.status === "unavailable"}
          <div class="cv-alert cv-alert--warning" role="alert">
            <span class="cv-alert__message">{translate("tracker.goalUnavailable")}</span>
          </div>
        {:else if goalResult.status === "invalid"}
          <div class="cv-alert cv-alert--error" role="alert">
            <span class="cv-alert__message">{translate("tracker.goalInvalid")}</span>
          </div>
        {:else if goalPlan}
          <output class="grid gap-2">
            <div class="cv-grid-out">
              <div class="cv-grid-out-row">
                <span class="cv-grid-out-label">{translate("tracker.goalTargetRate")}</span>
                <span class="cv-grid-out-value">{formatGoalRate(goalPlan.targetRate)}</span>
              </div>
              <div class="cv-grid-out-row">
                <span class="cv-grid-out-label">{translate("tracker.goalTargetFinal")}</span>
                <span class="cv-grid-out-value"
                  >{formatGoalApproxNumber(goalPlan.targetProjectedFinalScore, 0)}</span
                >
              </div>
              <div class="cv-grid-out-row">
                <span class="cv-grid-out-label">{translate("tracker.goalRequiredFinal")}</span>
                <span class="cv-grid-out-value"
                  >{formatGoalApproxNumber(goalPlan.requiredFinalScore, 0)}</span
                >
              </div>
              <div class="cv-grid-out-row">
                <span class="cv-grid-out-label">{translate("tracker.goalRequiredRate")}</span>
                <span class="cv-grid-out-value">{formatGoalRate(goalPlan.requiredRate)}</span>
              </div>
              {#if goalPlan.dailyRequiredScore !== undefined}
                <div class="cv-grid-out-row">
                  <span class="cv-grid-out-label">{translate("tracker.goalDailyTarget")}</span>
                  <span class="cv-grid-out-value"
                    >{formatGoalDaily(goalPlan.dailyRequiredScore)}</span
                  >
                </div>
              {/if}
            </div>
            <GoalProjectionChart
              user={goalPlan.user}
              target={goalPlan.target}
              deadlineAt={goalPlan.deadlineAt}
              locale={text.locale}
              userLabel={translate("tracker.goalUserLine")}
              targetLabel={translate("tracker.goalTargetLine")}
              ariaLabel={translate("tracker.goalProjectionChart")}
            />
          </output>
        {/if}
      </section>
    {/if}
  </form>
  {#snippet actions()}
    <button class="cv-button" type="button" onclick={closeGoalCalculator}
      >{translate("shared.action.close")}</button
    >
    <button
      class="cv-button cv-button--contained"
      type="submit"
      form="tracker-goal-form"
      disabled={!goalCanSubmit}>{translate("tracker.calculateGoal")}</button
    >
  {/snippet}
</Dialog>

<style>
  .tracker-event-combobox {
    position: relative;
    width: 100%;
    max-width: 300px;
  }

  .tracker-popup-indicator {
    color: var(--cv-action-active);
  }

  .tracker-event-suggestions {
    position: absolute;
    inset: calc(100% + 4px) 0 auto;
    max-width: none;
    max-height: 20rem;
  }

  .tracker-event-summary {
    display: flex;
    align-items: center;
    gap: 16px;
    margin-top: 16px;
  }

  .tracker-event-banner {
    display: block;
    flex: 0 0 auto;
    width: 10rem;
    aspect-ratio: 16 / 7;
    overflow: hidden;
    border-radius: var(--cv-radius);
    background-color: var(--cv-action-hover);
  }

  .tracker-header-progress {
    display: inline-block;
    width: 24px;
    height: 24px;
    vertical-align: middle;
  }

  .tracker-time-travel {
    padding: 0 8px 8px;
  }

  .tracker-snapshot-banner {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin-top: 4px;
  }

  :global(.tracker-overview) {
    margin-bottom: 16px;
  }

  .tracker-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 8px 0 16px;
  }

  .tracker-row {
    cursor: pointer;
  }

  .tracker-rank-cell {
    font-weight: 400;
    text-align: left;
  }

  .tracker-reward-degree {
    display: block;
    min-width: 160px;
    max-width: 220px;
    max-height: 40px;
    aspect-ratio: 19 / 4;
    overflow: hidden;
  }

  .tracker-user {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 100px;
  }

  .tracker-user-name {
    overflow-wrap: anywhere;
  }

  .tracker-collapse-cell {
    padding-top: 0;
    padding-bottom: 0;
  }

  .tracker-mobile-row {
    display: grid;
    gap: 4px;
    padding: 4px 8px 8px;
    cursor: pointer;
  }

  :global(.tracker-avatar) {
    position: relative;
    display: block;
    flex: 0 0 auto;
    width: 40px;
    height: 40px;
    overflow: hidden;
    border-radius: var(--cv-radius);
    background-color: var(--cv-action-hover);
  }

  .tracker-details {
    display: grid;
    gap: 16px;
    padding: 16px 0;
  }

  .tracker-details-player {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 16px;
  }

  .tracker-profile-art {
    position: relative;
    display: block;
    flex: 0 0 auto;
    width: min(14rem, 100%);
    aspect-ratio: 940 / 530;
    overflow: hidden;
    border-radius: var(--cv-radius);
  }

  :global(.tracker-profile-card) {
    position: absolute;
    inset: 0;
    display: block;
    background-color: var(--cv-action-hover);
  }

  .tracker-profile-stats {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }

  .tracker-profile-titles {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(9rem, 1fr));
    gap: 8px;
    margin-top: 8px;
  }

  .tracker-profile-title {
    display: block;
    aspect-ratio: 180 / 80;
  }

  .tracker-profile-title.is-main {
    grid-column: span 2;
    aspect-ratio: 380 / 80;
  }

  .tracker-details-grid {
    max-width: 36rem;
  }

  .tracker-graph-region {
    min-width: 0;
  }

  .tracker-graph-paper {
    margin: 16px 0;
    padding: 8px;
  }

  .tracker-speed-table {
    margin: 16px 0;
  }

  .tracker-speed-table th[scope="row"] {
    font-weight: 400;
    text-align: left;
  }

  .tracker-number-cell {
    min-width: 80px;
  }
</style>
