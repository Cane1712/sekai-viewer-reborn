<script lang="ts">
  import { getDateTimeFormatContext } from "@platform/ui-shell/date-time-format";
  import { PUBLIC_SUPPORT_PAGE_URL } from "$app/env/public";
  import { resolve } from "$app/paths";
  import Icon from "@iconify/svelte";
  import { onMount, tick } from "svelte";
  import { SvelteMap } from "svelte/reactivity";
  import {
    createI18nTranslator,
    getLocalI18nMessages,
    resolveStreamingMessages
  } from "#lib/i18n/runtime.js";
  import { supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
  import {
    DEFAULT_REGION,
    normalizeRegion,
    PREFERRED_REGION_CHANGE_EVENT,
    PREFERRED_REGION_STORAGE_KEY,
    persistPreferredRegion,
    resolvePreferredRegion
  } from "#lib/i18n/region.js";
  import {
    getMusicAssetServer,
    getMusicJacketAssetURL,
    getGachaBannerAssetURL,
    getGachaLogoAssetURL
  } from "#lib/assets/index.js";
  import { trackPromise } from "#lib/promise-cache.js";
  import {
    formatShortDate,
    formatShortDateRange,
    getLatestCardArt,
    HOME_LATEST_CARD_COUNT,
    HOME_NEWS_COUNT
  } from "#lib/domain/home-latest.js";
  import { openGameNewsTarget } from "#lib/game-news-navigation.js";
  import {
    createCardFrameLabels,
    getCardFrameLabel
  } from "#lib/components/card/card-presentation.js";
  import CurrentEventCard from "#lib/components/event/CurrentEventCard.svelte";
  import HomeLatestCardArt from "#lib/components/card/HomeLatestCardArt.svelte";
  import RegionBadgeSwitch from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import AssetImage from "#lib/components/shared/AssetImage.svelte";
  import ViewAllLink from "#lib/components/shared/ViewAllLink.svelte";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import type { GameNewsItem, GameNewsLoadResult } from "#lib/server/game-news.js";
  import { getContentDisplaySettings } from "#lib/settings/content-display.js";
  import { getHomeSiteUpdateNotice } from "#lib/home-site-update-notice.js";
  import type { HomeRegionData } from "#lib/server/home-page-data.js";
  import {
    CURRENT_EVENT_BACKDROP_CLASS,
    CURRENT_EVENT_BOTTOM_SCRIM_CLASS,
    CURRENT_EVENT_CONTENT_ART_CLASS,
    CURRENT_EVENT_CONTENT_CLASS,
    CURRENT_EVENT_SCRIM_CLASS,
    CURRENT_EVENT_STAGE_CLASS
  } from "#lib/styles/current-event-stage.js";
  import type { PageData } from "./$types";

  const dateTimeFormat = getDateTimeFormatContext();

  const HOME_I18N_NAMESPACES = ["common", "home", "event", "error"] as const;

  let { data }: { data: PageData } = $props();
  const getSiteUpdateNotice = getHomeSiteUpdateNotice();
  const siteUpdateNotice = $derived(getSiteUpdateNotice());
  const supportPageUrl = PUBLIC_SUPPORT_PAGE_URL?.trim() || resolve("support");
  const mergeHomeMessages = (messages: Record<string, string>): Record<string, string> => ({
    ...getLocalI18nMessages(HOME_I18N_NAMESPACES),
    ...messages
  });
  const getInitialMessages = (): Record<string, string> =>
    mergeHomeMessages(resolveStreamingMessages(data.i18nMessages, HOME_I18N_NAMESPACES));
  const getInitialI18nText = (key: string): string =>
    createI18nTranslator(data.uiLocale, getInitialMessages())(key);
  let idLabel = $state(getInitialI18nText("idLabel"));
  let bannerAltSuffix = $state(getInitialI18nText("bannerAltSuffix"));
  let latestDataLoadingEvents = $state(getInitialI18nText("latestData.loadingEvents"));
  let latestDataLoading = $state(getInitialI18nText("latestData.loading"));
  let noEventLabel = $state(getInitialI18nText("noCurrentEventData"));
  let eventTrackerLabel = $state(getInitialI18nText("shared.shell.eventTracker"));
  let disclaimerText = $state(getInitialI18nText("disclaimer"));
  let mixedUnitLabel = $state(getInitialI18nText("shared.game.mixedUnit"));
  let footerBrandLabel = $state(getInitialI18nText("footer.brand"));
  let footerDescription = $state(getInitialI18nText("footer.description"));
  let versionInfoTitle = $state(getInitialI18nText("versionInfo.title"));
  let versionAppLabel = $state(getInitialI18nText("versionInfo.appLabel"));
  let versionDataLabel = $state(getInitialI18nText("versionInfo.dataLabel"));
  let versionAssetLabel = $state(getInitialI18nText("versionInfo.assetLabel"));
  let latestDataTitle = $state(getInitialI18nText("latestData.title"));
  let latestDataCaption = $state(getInitialI18nText("latestData.caption"));
  let latestDataCardsLabel = $state(getInitialI18nText("navigation.cards"));
  let latestDataMusicsLabel = $state(getInitialI18nText("navigation.songs"));
  let latestDataGachasLabel = $state(getInitialI18nText("navigation.gachas"));
  let latestDataEventsLabel = $state(getInitialI18nText("navigation.events"));
  let latestDataNoData = $state(getInitialI18nText("latestData.noData"));
  let latestDataViewAll = $state(getInitialI18nText("latestData.viewAll"));
  let latestDataLoadFailed = $state(getInitialI18nText("latestData.loadFailed"));
  let latestDataPermanent = $state(getInitialI18nText("latestData.permanent"));
  let homeNewsTitle = $state(getInitialI18nText("homeNews.title"));
  let latestDataViewAllSection = $state(getInitialI18nText("latestData.viewAllSection"));
  let homeNewsLoading = $state(getInitialI18nText("homeNews.loading"));
  let homeNewsEmpty = $state(getInitialI18nText("homeNews.empty"));
  let homeNewsUnavailable = $state(getInitialI18nText("homeNews.unavailable"));
  let homeNewsError = $state(getInitialI18nText("homeNews.error"));
  let homeNewsDateUnavailable = $state(getInitialI18nText("homeNews.dateUnavailable"));
  let directoryTitle = $state(getInitialI18nText("directory.title"));
  let gameContentRegionLabel = $state(getInitialI18nText("settings.gameContentRegion"));
  let homeTitle = $state(getInitialI18nText("shared.shell.home"));
  let currentEventOngoing = $state(getInitialI18nText("currentEvent.status.ongoing"));
  let currentEventUpcoming = $state(getInitialI18nText("currentEvent.status.upcoming"));
  let currentEventEnded = $state(getInitialI18nText("currentEvent.status.ended"));
  let currentEventElapsed = $state(getInitialI18nText("currentEvent.elapsed"));
  let currentEventViewEvent = $state(getInitialI18nText("shared.action.viewEvent"));
  let translationRequestId = 0;
  let currentMessages = $state<Record<string, string>>(getInitialMessages());
  let currentTranslate = $derived(createI18nTranslator(data.uiLocale, currentMessages));
  const cardFrameLabels = $derived(createCardFrameLabels(currentTranslate));
  let iframeDialog = $state<HTMLDialogElement | null>(null);
  let iframeUrl = $state<string | null>(null);

  // ── Region state ───────────────────────────────────────────────────
  // Every section header shares the visible "View all"; the name says which.
  const viewAllSectionLabel = (section: string): string =>
    latestDataViewAllSection.replace("{section}", section);
  const getInitialSelectedRegion = (): SupportedRegion => data.initialRegion;
  let selectedRegion = $state<SupportedRegion>(getInitialSelectedRegion());
  const loadedRegionData = $state<Partial<Record<SupportedRegion, HomeRegionData>>>({});
  const regionDataPromises = $state<Partial<Record<SupportedRegion, Promise<HomeRegionData>>>>({});
  const regionDataAbortControllers = new SvelteMap<SupportedRegion, AbortController>();
  const regionDataErrors = new SvelteMap<SupportedRegion, unknown>();
  const pendingRegionData = new Promise<HomeRegionData>(() => {});
  function getInitialRegionData(): Promise<HomeRegionData> {
    return Promise.all([data.initialCard, data.initialLatestData, data.initialNews]).then(
      ([card, latestData, news]) =>
        ({ region: data.initialRegion, card, latestData, news }) satisfies HomeRegionData
    );
  }

  const initialRegionData = getInitialRegionData();

  const selectRegion = (r: SupportedRegion): void => {
    persistPreferredRegion(r);
  };

  const isRecord = (value: unknown): value is Record<string, unknown> =>
    value !== null && typeof value === "object" && !Array.isArray(value);

  const isHomeRegionData = (value: unknown, region: SupportedRegion): value is HomeRegionData => {
    if (!isRecord(value) || value.region !== region) {
      return false;
    }

    const card = value.card;
    const latestData = value.latestData;

    return (
      isRecord(card) &&
      isRecord(latestData) &&
      Array.isArray(latestData.cards) &&
      Array.isArray(latestData.musics) &&
      Array.isArray(latestData.gachas) &&
      isRecord(value.news)
    );
  };

  async function fetchHomeRegionData(
    region: SupportedRegion,
    signal: AbortSignal
  ): Promise<HomeRegionData> {
    const response = await globalThis.fetch(`/api/home/${encodeURIComponent(region)}`, { signal });
    if (!response.ok) {
      throw new Error(`Failed to load homepage data for ${region}.`);
    }

    const payload: unknown = await response.json();
    if (!isHomeRegionData(payload, region)) {
      throw new Error(`Homepage data for ${region} was malformed.`);
    }

    return payload;
  }

  function ensureRegionData(region: SupportedRegion): Promise<HomeRegionData> {
    if (region === data.initialRegion) {
      return initialRegionData;
    }

    const loaded = loadedRegionData[region];
    if (loaded) {
      return Promise.resolve(loaded);
    }

    const pending = regionDataPromises[region];
    if (pending) {
      return pending;
    }

    regionDataErrors.delete(region);
    const controller = new AbortController();
    regionDataAbortControllers.set(region, controller);
    const request = fetchHomeRegionData(region, controller.signal)
      .then((regionData) => {
        loadedRegionData[region] = regionData;
        return regionData;
      })
      .catch((error: unknown) => {
        regionDataErrors.set(region, error);
        throw error;
      })
      .finally(() => {
        if (regionDataAbortControllers.get(region) === controller) {
          regionDataAbortControllers.delete(region);
        }
      });
    return trackPromise(regionDataPromises, region, request);
  }

  const updateSelectedRegion = (region: SupportedRegion): void => {
    if (region === selectedRegion) {
      return;
    }

    void ensureRegionData(region).catch(() => {});
    selectedRegion = region;
  };

  onMount(() => {
    updateSelectedRegion(resolvePreferredRegion());

    const handlePreferredRegionChange = (event: Event): void => {
      updateSelectedRegion(
        normalizeRegion((event as CustomEvent<SupportedRegion>).detail, DEFAULT_REGION)
      );
    };
    const handlePreferredRegionStorageChange = (event: StorageEvent): void => {
      if (event.key === PREFERRED_REGION_STORAGE_KEY) {
        updateSelectedRegion(normalizeRegion(event.newValue, DEFAULT_REGION));
      }
    };
    window.addEventListener(PREFERRED_REGION_CHANGE_EVENT, handlePreferredRegionChange);
    window.addEventListener("storage", handlePreferredRegionStorageChange);

    return () => {
      window.removeEventListener(PREFERRED_REGION_CHANGE_EVENT, handlePreferredRegionChange);
      window.removeEventListener("storage", handlePreferredRegionStorageChange);
      for (const controller of regionDataAbortControllers.values()) {
        controller.abort();
      }
      regionDataAbortControllers.clear();
    };
  });

  // ── i18n ───────────────────────────────────────────────────────────
  $effect(() => {
    const requestId = ++translationRequestId;
    const messagesOrPromise = data.i18nMessages;
    void refreshPageTranslations(data.uiLocale, messagesOrPromise, requestId);
  });

  const applyTranslations = (translate: (key: string) => string): void => {
    idLabel = translate("idLabel");
    bannerAltSuffix = translate("bannerAltSuffix");
    latestDataLoadingEvents = translate("latestData.loadingEvents");
    latestDataLoading = translate("latestData.loading");
    noEventLabel = translate("noCurrentEventData");
    eventTrackerLabel = translate("shared.shell.eventTracker");
    disclaimerText = translate("disclaimer");
    mixedUnitLabel = translate("shared.game.mixedUnit");
    footerBrandLabel = translate("footer.brand");
    footerDescription = translate("footer.description");
    versionInfoTitle = translate("versionInfo.title");
    versionAppLabel = translate("versionInfo.appLabel");
    versionDataLabel = translate("versionInfo.dataLabel");
    versionAssetLabel = translate("versionInfo.assetLabel");
    latestDataTitle = translate("latestData.title");
    latestDataCaption = translate("latestData.caption");
    latestDataCardsLabel = translate("navigation.cards");
    latestDataMusicsLabel = translate("navigation.songs");
    latestDataGachasLabel = translate("navigation.gachas");
    latestDataEventsLabel = translate("navigation.events");
    latestDataNoData = translate("latestData.noData");
    latestDataViewAll = translate("latestData.viewAll");
    latestDataLoadFailed = translate("latestData.loadFailed");
    latestDataPermanent = translate("latestData.permanent");
    homeNewsTitle = translate("homeNews.title");
    latestDataViewAllSection = translate("latestData.viewAllSection");
    homeNewsLoading = translate("homeNews.loading");
    homeNewsEmpty = translate("homeNews.empty");
    homeNewsUnavailable = translate("homeNews.unavailable");
    homeNewsError = translate("homeNews.error");
    homeNewsDateUnavailable = translate("homeNews.dateUnavailable");
    directoryTitle = translate("directory.title");
    gameContentRegionLabel = translate("settings.gameContentRegion");
    homeTitle = translate("shared.shell.home");
    currentEventOngoing = translate("currentEvent.status.ongoing");
    currentEventUpcoming = translate("currentEvent.status.upcoming");
    currentEventEnded = translate("currentEvent.status.ended");
    currentEventElapsed = translate("currentEvent.elapsed");
    currentEventViewEvent = translate("shared.action.viewEvent");
  };

  const refreshPageTranslations = async (
    localeValue: string,
    messagesOrPromise: typeof data.i18nMessages,
    requestId: number
  ): Promise<void> => {
    let messages: Record<string, string>;
    try {
      messages = await messagesOrPromise;
    } catch {
      return;
    }
    if (requestId !== translationRequestId) return;

    const resolvedMessages = mergeHomeMessages(messages);
    applyTranslations(createI18nTranslator(localeValue, resolvedMessages));
    currentMessages = resolvedMessages;
  };

  // ── Helpers ────────────────────────────────────────────────────────
  const isNuverseRegion = (region: SupportedRegion): boolean =>
    region === "tw" || region === "kr" || region === "cn";

  const getDisplayAssetVersion = (
    region: SupportedRegion,
    versions: { assetVersion: string | null; cdnVersion?: string | null } | null | undefined
  ): string | null => {
    if (!versions?.assetVersion) {
      return null;
    }

    if (isNuverseRegion(region) && versions.cdnVersion) {
      return `${versions.assetVersion} - ${versions.cdnVersion}`;
    }

    return versions.assetVersion;
  };

  const getDisplayDataVersion = (
    versions: { dataVersion: string | null } | null | undefined
  ): string | null => {
    return versions?.dataVersion ?? null;
  };

  const openInternal = (url: string): void => {
    iframeUrl = url;
    void tick().then(() => {
      if (iframeUrl === url && iframeDialog && !iframeDialog.open) iframeDialog.showModal();
    });
  };

  const openNewsTarget = (target: GameNewsItem["target"]): void => {
    openGameNewsTarget(target, openInternal);
  };

  // ── Derived data for selected region ───────────────────────────────
  const selectedRegionDataPromise = $derived.by(() => {
    if (selectedRegion === data.initialRegion) {
      return initialRegionData;
    }

    const loaded = loadedRegionData[selectedRegion];
    if (loaded) {
      return Promise.resolve(loaded);
    }

    if (regionDataErrors.has(selectedRegion)) {
      return Promise.reject(regionDataErrors.get(selectedRegion));
    }

    return regionDataPromises[selectedRegion] ?? pendingRegionData;
  });
  const latestDataPromise = $derived.by(() =>
    selectedRegion === data.initialRegion
      ? data.initialLatestData
      : selectedRegionDataPromise.then((regionData) => regionData.latestData)
  );
  const newsPromise = $derived.by(() =>
    selectedRegion === data.initialRegion
      ? data.initialNews
      : selectedRegionDataPromise.then((regionData) => regionData.news)
  );
  const currentEventPromise = $derived.by(() =>
    selectedRegion === data.initialRegion
      ? data.initialCard
      : selectedRegionDataPromise.then((regionData) => regionData.card)
  );
  const directoryItems = $derived([
    {
      key: "characters",
      navigationKey: "navigation.characters",
      href: `/characters/${selectedRegion}`,
      icon: "mdi:account-group"
    },
    {
      key: "cards",
      navigationKey: "navigation.cards",
      href: `/cards/${selectedRegion}`,
      icon: "mdi:cards-outline"
    },
    {
      key: "musics",
      navigationKey: "navigation.songs",
      href: `/musics/${selectedRegion}`,
      icon: "mdi:music-note-outline"
    },
    {
      key: "events",
      navigationKey: "navigation.events",
      href: `/events/${selectedRegion}`,
      icon: "mdi:calendar-star"
    },
    {
      key: "gachas",
      navigationKey: "navigation.gachas",
      href: `/gachas/${selectedRegion}`,
      icon: "mdi:gift-outline"
    },
    {
      key: "virtualLives",
      navigationKey: "navigation.virtualLives",
      href: `/virtual-lives/${selectedRegion}`,
      icon: "mdi:account-voice"
    }
  ]);
  const formatNewsDate = (value: number | null): string =>
    formatShortDate(value, data.uiLocale, dateTimeFormat) ?? homeNewsDateUnavailable;
  const visibleNews = (result: GameNewsLoadResult): GameNewsItem[] =>
    result.status === "ready"
      ? result.items
          .filter(
            (item) => getContentDisplaySettings().showSpoilerContent || item.startAt <= Date.now()
          )
          .sort((a, b) => b.startAt - a.startAt)
          .slice(0, HOME_NEWS_COUNT)
      : [];
  const currentEventLabels = $derived({
    id: idLabel,
    mixedUnit: mixedUnitLabel,
    bannerAltSuffix,
    eventTracker: eventTrackerLabel,
    viewEvent: currentEventViewEvent,
    elapsed: currentEventElapsed,
    status: {
      ongoing: currentEventOngoing,
      upcoming: currentEventUpcoming,
      ended: currentEventEnded
    }
  });
  const STATE_MESSAGE_CLASS = "py-6 text-center text-sm";
  // Clear of the stage's corner "View all" link: below it on phones, beside it from `sm` up.
  const STAGE_MESSAGE_CLASS =
    "content-card-shell rounded-3xl px-6 pt-14 pb-6 text-center text-sm sm:px-28 sm:pt-6";
  // A news row: date, tag, title, and the link button; shared with its loading placeholder.
  const NEWS_ROW_CLASS =
    "grid grid-cols-[auto_minmax(0,auto)_minmax(0,1fr)] items-center gap-x-2 gap-y-1 py-2 sm:grid-cols-[4.5rem_5rem_minmax(0,1fr)_auto] sm:gap-x-3";
  const LATEST_DUO_CLASS =
    "grid grid-cols-1 gap-7 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:gap-8";
</script>

{#snippet sectionHeader(id: string, title: string, caption: string | null, href: string | null)}
  <div class="mb-4 flex items-center justify-between gap-3">
    <div class="flex min-w-0 flex-wrap items-baseline gap-x-3 gap-y-1">
      <h2 {id} class="text-lg font-bold tracking-tight text-(--archive-text-strong) md:text-xl">
        {title}
      </h2>
      {#if caption}
        <p class="text-sm text-(--archive-text-muted)">{caption}</p>
      {/if}
    </div>
    {#if href}
      <ViewAllLink {href} label={latestDataViewAll} ariaLabel={viewAllSectionLabel(title)} />
    {/if}
  </div>
{/snippet}

{#snippet subHeader(title: string, href: string)}
  <div class="mb-2 flex min-h-11 items-center justify-between gap-2">
    <h3 class="text-base font-bold text-(--archive-text-strong)">{title}</h3>
    <ViewAllLink {href} label={latestDataViewAll} ariaLabel={viewAllSectionLabel(title)} />
  </div>
{/snippet}

<!-- ──── Region-switchable data area ────────────────────────────────── -->
<section role="group" use:swipeRegion>
  <div class="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <h1 class="text-sm font-semibold text-(--archive-text-muted)">{homeTitle}</h1>
    <!-- Phones switch the region from the settings menu, so the whole labelled group is hidden. -->
    <div
      class="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2 max-md:hidden"
      role="group"
      aria-labelledby="content-region-label"
    >
      <span
        id="content-region-label"
        class="sr-only text-xs text-(--archive-text-muted) sm:not-sr-only"
        >{gameContentRegionLabel}</span
      >
      <RegionBadgeSwitch
        variant="segmented"
        options={supportedRegions.map((r) =>
          r === selectedRegion
            ? { key: r, label: r.toUpperCase(), active: true }
            : { key: r, label: r.toUpperCase(), active: false, onclick: () => selectRegion(r) }
        )}
      />
    </div>
  </div>

  {#if siteUpdateNotice}
    <div class="mb-4">
      {@render siteUpdateNotice()}
    </div>
  {/if}

  <section
    class="relative mb-10"
    data-onboarding-target="home-current-events"
    aria-labelledby="current-event-title"
  >
    <h2 id="current-event-title" class="sr-only">{latestDataEventsLabel}</h2>
    <!-- The stage's own corner link replaces a visible section header. -->
    <ViewAllLink
      href={resolve("/events/[region]", { region: selectedRegion })}
      label={latestDataViewAll}
      ariaLabel={viewAllSectionLabel(latestDataEventsLabel)}
      class="absolute inset-e-2 top-2 z-10 rounded-full bg-(--archive-surface-default)/80"
    />
    {#await currentEventPromise}
      <div class={CURRENT_EVENT_STAGE_CLASS} aria-busy="true">
        <span class="sr-only" role="status" aria-live="polite">{latestDataLoadingEvents}</span>
        <!-- The same full-bleed backdrop stage and scrim as CurrentEventCard: a 224px art block
             above the content on phones, behind it from md. -->
        <div class={CURRENT_EVENT_BACKDROP_CLASS} aria-hidden="true">
          <div class="skeleton size-full rounded-none"></div>
          <div class={CURRENT_EVENT_SCRIM_CLASS}></div>
          <div class={CURRENT_EVENT_BOTTOM_SCRIM_CLASS}></div>
        </div>
        <div
          class={`${CURRENT_EVENT_CONTENT_CLASS} ${CURRENT_EVENT_CONTENT_ART_CLASS}`}
          aria-hidden="true"
        >
          <div class="skeleton h-5 w-40 rounded"></div>
          <div class="skeleton h-26 w-52 rounded md:h-36 md:w-75"></div>
          <div class="skeleton h-8 w-4/5 rounded"></div>
          <div class="skeleton h-5 w-56 max-w-full rounded"></div>
          <div class="mt-1 flex flex-col gap-2 md:mt-auto">
            <div class="skeleton h-4 w-24 rounded"></div>
            <div class="skeleton h-8 w-64 max-w-full rounded md:h-10"></div>
          </div>
          <div class="flex flex-col gap-2">
            <div class="skeleton h-1 w-full rounded-full"></div>
            <div class="flex justify-between gap-3">
              <div class="skeleton h-4 w-16 rounded"></div>
              <div class="skeleton h-4 w-24 rounded"></div>
            </div>
          </div>
          <div class="mt-1 flex gap-3">
            <div class="skeleton h-11 flex-1 rounded-field md:w-40 md:flex-none"></div>
            <div class="skeleton h-11 flex-1 rounded-field md:w-40 md:flex-none"></div>
          </div>
        </div>
      </div>
    {:then card}
      {#if card.event}
        <CurrentEventCard
          region={card.region}
          event={card.event}
          uiLocale={data.uiLocale}
          translate={currentTranslate}
          unitProfiles={card.unitProfiles}
          labels={currentEventLabels}
        />
      {:else}
        <p
          class={`${STAGE_MESSAGE_CLASS} ${card.error ? "text-error" : "text-(--archive-text-muted)"}`}
        >
          {card.error || card.noEventMessage || noEventLabel}
        </p>
      {/if}
    {:catch _}
      <p class={`${STAGE_MESSAGE_CLASS} text-error`}>
        {data.currentEventLoadFailedMessage}
      </p>
    {/await}
  </section>

  <nav class="mb-10" aria-label={directoryTitle} data-onboarding-target="home-catalogue-directory">
    <ul class="grid grid-cols-3 gap-2 xl:grid-cols-6 xl:gap-3">
      {#each directoryItems as item (item.key)}
        <li class="min-w-0">
          <a
            href={item.href}
            class="card-hover-lift content-card-shell flex h-full min-w-0 flex-col items-center gap-2 rounded-xl px-1 py-3 text-center text-sm font-bold text-(--archive-text-strong) sm:flex-row sm:gap-3 sm:p-3 sm:text-start sm:text-sm"
          >
            <span
              class="grid size-9 shrink-0 place-items-center rounded-lg bg-primary/15 text-primary"
            >
              <Icon icon={item.icon} class="size-5" aria-hidden="true" />
            </span>
            <span class="max-w-full min-w-0 truncate">{currentTranslate(item.navigationKey)}</span>
            <Icon
              icon="mdi:arrow-right"
              class="ms-auto hidden size-4 shrink-0 text-(--archive-text-muted) sm:block rtl:-scale-x-100"
              aria-hidden="true"
            />
          </a>
        </li>
      {/each}
    </ul>
  </nav>

  <section
    class="mb-10"
    data-onboarding-target="home-latest-data"
    aria-labelledby="latest-data-title"
  >
    {@render sectionHeader(
      "latest-data-title",
      latestDataTitle,
      latestDataCaption.replace("{region}", selectedRegion.toUpperCase()),
      null
    )}
    {#if latestDataPromise}
      {#await latestDataPromise}
        <div role="status" aria-busy="true" aria-label={latestDataLoading}>
          <div class="flex flex-col gap-7" aria-hidden="true">
            <div>
              <div class="skeleton mb-2 h-11 w-20 rounded"></div>
              <div class="flex gap-3 overflow-hidden md:grid md:grid-cols-4 md:gap-4">
                {#each [1, 2, 3, 4] as skeleton (skeleton)}
                  <div class="w-[68%] shrink-0 md:w-auto">
                    <div class="skeleton aspect-video rounded-xl"></div>
                    <div class="skeleton mt-2 h-4 w-3/4 rounded"></div>
                    <div class="skeleton mt-1 h-3 w-1/2 rounded"></div>
                  </div>
                {/each}
              </div>
            </div>
            <div class={LATEST_DUO_CLASS}>
              <div class="min-w-0">
                <div class="skeleton mb-2 h-11 w-20 rounded"></div>
                {#each [1, 2, 3] as skeleton (skeleton)}
                  <div class="flex items-center gap-3 py-3">
                    <div class="skeleton size-14 shrink-0 rounded-lg"></div>
                    <div class="skeleton h-4 w-3/4 rounded"></div>
                  </div>
                {/each}
              </div>
              <div class="min-w-0">
                <div class="skeleton mb-2 h-11 w-20 rounded"></div>
                <div class="grid grid-cols-2 gap-3 md:gap-4">
                  {#each [1, 2] as skeleton (skeleton)}
                    <div class="skeleton aspect-488/208 rounded-xl"></div>
                  {/each}
                </div>
              </div>
            </div>
          </div>
        </div>
      {:then regionData}
        {#if regionData.cards.length === 0 && regionData.musics.length === 0 && regionData.gachas.length === 0}
          <p class={`${STATE_MESSAGE_CLASS} text-(--archive-text-muted)`}>{latestDataNoData}</p>
        {:else}
          <div class="flex flex-col gap-7">
            <div class="min-w-0">
              {@render subHeader(latestDataCardsLabel, `/cards/${regionData.region}`)}
              {#if regionData.cards.length > 0}
                <ul
                  class="-mx-3 flex snap-x snap-mandatory scroll-px-3 gap-3 overflow-x-auto px-3 scrollbar-none md:mx-0 md:grid md:grid-cols-4 md:gap-4 md:overflow-visible md:px-0"
                >
                  {#each regionData.cards.slice(0, HOME_LATEST_CARD_COUNT) as card (card.id)}
                    {@const art = getLatestCardArt(card, regionData.region)}
                    {@const frameLabel = getCardFrameLabel(card, cardFrameLabels)}
                    <li class="w-[68%] shrink-0 snap-start md:w-auto md:min-w-0">
                      <a
                        href="/card/{regionData.region}/{card.id}"
                        class="group block min-w-0"
                        data-home-card-thumbnail
                      >
                        <div
                          class="card-hover-lift relative isolate aspect-video overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
                          data-home-card-stage
                        >
                          <HomeLatestCardArt {card} {art} fallbackLabel={card.id} />
                        </div>
                        <p class="mt-2 truncate text-sm font-semibold text-(--archive-text-strong)">
                          {card.prefix ?? card.id}
                        </p>
                        {#if card.characterName}
                          <p class="truncate text-xs text-(--archive-text-muted)">
                            {card.characterName}
                          </p>
                        {/if}
                        {#if frameLabel}
                          <span class="sr-only">{frameLabel}</span>
                        {/if}
                      </a>
                    </li>
                  {/each}
                </ul>
              {:else}
                <p class="text-xs text-(--archive-text-muted)">{latestDataNoData}</p>
              {/if}
            </div>

            <div class={LATEST_DUO_CLASS}>
              <div class="min-w-0">
                {@render subHeader(latestDataMusicsLabel, `/musics/${regionData.region}`)}
                {#if regionData.musics.length > 0}
                  <ul class="divide-y divide-(--archive-border-subtle)">
                    {#each regionData.musics as music (music.id)}
                      {@const publishedDate = formatShortDate(
                        music.publishedAt,
                        data.uiLocale,
                        dateTimeFormat
                      )}
                      <li>
                        <a
                          href="/music/{regionData.region}/{music.id}"
                          class="group flex min-w-0 items-center gap-3 py-3"
                          data-home-music-row
                        >
                          <div
                            class="size-14 shrink-0 overflow-hidden rounded-lg bg-(--archive-surface-sunken)"
                          >
                            {#if music.assetBundleName}
                              <AssetImage
                                src={getMusicJacketAssetURL(
                                  music.assetBundleName,
                                  getMusicAssetServer(regionData.region, music.availableRegions)
                                )}
                                alt=""
                                loadMode="visible"
                                imageClass="size-full object-cover"
                                buttonClass="block size-full"
                              />
                            {/if}
                          </div>
                          <div class="min-w-0 flex-1">
                            <p
                              class="truncate text-sm/snug font-semibold text-(--archive-text-strong) group-hover:text-primary"
                            >
                              {music.title ?? music.id}
                            </p>
                            <p class="truncate text-xs text-(--archive-text-muted)">
                              {music.composer ?? music.id}
                            </p>
                          </div>
                          {#if publishedDate}
                            <span class="shrink-0 text-xs text-(--archive-text-muted) tabular-nums"
                              >{publishedDate}</span
                            >
                          {/if}
                        </a>
                      </li>
                    {/each}
                  </ul>
                {:else}
                  <p class="text-xs text-(--archive-text-muted)">{latestDataNoData}</p>
                {/if}
              </div>

              <div class="min-w-0">
                {@render subHeader(latestDataGachasLabel, `/gachas/${regionData.region}`)}
                {#if regionData.gachas.length > 0}
                  <ul class="grid grid-cols-2 gap-3 md:gap-4">
                    {#each regionData.gachas as gacha (gacha.id)}
                      {@const period = formatShortDateRange(
                        gacha.startAt,
                        gacha.endAt,
                        data.uiLocale,
                        dateTimeFormat,
                        latestDataPermanent
                      )}
                      <li class="min-w-0">
                        <a href="/gacha/{regionData.region}/{gacha.id}" class="group block min-w-0">
                          <div
                            class="card-hover-lift aspect-488/208 overflow-hidden rounded-xl bg-(--archive-surface-sunken)"
                          >
                            <AssetImage
                              src={getGachaBannerAssetURL(gacha.id, regionData.region)}
                              fallbackSrc={gacha.assetBundleName
                                ? getGachaLogoAssetURL(gacha.assetBundleName, regionData.region)
                                : undefined}
                              alt=""
                              loadMode="visible"
                              imageClass="size-full object-cover"
                              buttonClass="block size-full"
                            />
                          </div>
                          <p
                            class="mt-2 line-clamp-2 text-sm/snug font-semibold text-(--archive-text-strong) group-hover:text-primary"
                          >
                            {gacha.name ?? gacha.id}
                          </p>
                          {#if period}
                            <p class="text-xs text-(--archive-text-muted) tabular-nums">{period}</p>
                          {/if}
                        </a>
                      </li>
                    {/each}
                  </ul>
                {:else}
                  <p class="text-xs text-(--archive-text-muted)">{latestDataNoData}</p>
                {/if}
              </div>
            </div>
          </div>
        {/if}
      {:catch _}
        <p class={`${STATE_MESSAGE_CLASS} text-error`}>{latestDataLoadFailed}</p>
      {/await}
    {/if}
  </section>

  <div class="grid grid-cols-1 items-start gap-10 lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]">
    <section
      class="min-w-0"
      data-onboarding-target="home-game-news"
      aria-labelledby="home-news-title"
    >
      {@render sectionHeader("home-news-title", homeNewsTitle, null, `/news/${selectedRegion}`)}
      {#if newsPromise}
        {#await newsPromise}
          <div class="divide-y divide-(--archive-border-subtle)" aria-busy="true">
            {#each [1, 2, 3, 4, 5] as skeleton (skeleton)}
              <!-- Same 4-column row as the loaded news item: date, tag, title, link button. -->
              <div class={NEWS_ROW_CLASS} aria-hidden="true">
                <div class="skeleton h-4 w-12 rounded"></div>
                <div class="skeleton h-4 w-16 rounded"></div>
                <div class="col-span-full flex min-h-11 items-center sm:col-span-1">
                  <div class="skeleton h-4 w-full rounded"></div>
                </div>
                <div class="col-start-3 row-start-1 size-11 justify-self-end sm:col-start-4"></div>
              </div>
            {/each}
            <span class="sr-only" role="status" aria-live="polite">{homeNewsLoading}</span>
          </div>
        {:then result}
          {#if result.status === "unavailable"}
            <p class={`${STATE_MESSAGE_CLASS} text-(--archive-text-muted)`}>
              {homeNewsUnavailable}
            </p>
          {:else if result.status === "error"}
            <p class={`${STATE_MESSAGE_CLASS} text-error`}>{homeNewsError}</p>
          {:else if visibleNews(result).length === 0}
            <p class={`${STATE_MESSAGE_CLASS} text-(--archive-text-muted)`}>{homeNewsEmpty}</p>
          {:else}
            <ul class="divide-y divide-(--archive-border-subtle)">
              {#each visibleNews(result) as item (item.id)}
                <li class={NEWS_ROW_CLASS}>
                  <time
                    class="text-xs text-(--archive-text-muted) tabular-nums"
                    datetime={new Date(item.startAt).toISOString()}
                    >{formatNewsDate(item.startAt)}</time
                  >
                  <span
                    class={`badge badge-xs badge-soft max-w-full justify-self-start truncate font-bold ${item.informationTag === "bug" ? "badge-warning" : "badge-primary"}`}
                    >{currentTranslate(`gameNews.tags.${item.informationTag}`)}</span
                  >
                  {#if item.target.kind === "none"}
                    <p
                      class="col-span-full line-clamp-2 py-1 text-sm font-semibold text-(--archive-text-strong) sm:col-span-1 sm:block sm:truncate"
                    >
                      {item.title}
                    </p>
                  {:else}
                    <button
                      type="button"
                      class="col-span-full flex min-h-11 min-w-0 cursor-pointer items-center text-start text-sm font-semibold text-(--archive-text-strong) hover:text-primary sm:col-span-1"
                      aria-label={`${currentTranslate(
                        item.target.kind === "internal"
                          ? "gameNews.openInternal"
                          : "gameNews.openExternal"
                      )}: ${item.title}`}
                      title={currentTranslate(
                        item.target.kind === "internal"
                          ? "gameNews.openInternal"
                          : "gameNews.openExternal"
                      )}
                      onclick={() => openNewsTarget(item.target)}
                    >
                      <span class="line-clamp-2 sm:block sm:truncate">{item.title}</span>
                    </button>
                    <a
                      class="btn btn-square btn-sm btn-ghost size-11 col-start-3 row-start-1 justify-self-end sm:col-start-4"
                      href={item.target.url}
                      target="_blank"
                      rel="noreferrer"
                      aria-label={currentTranslate("gameNews.openExternal")}
                      title={currentTranslate("gameNews.openExternal")}
                    >
                      <Icon icon="mdi:open-in-new" class="size-4" aria-hidden="true" />
                    </a>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        {:catch _}
          <p class={`${STATE_MESSAGE_CLASS} text-error`}>{homeNewsError}</p>
        {/await}
      {:else}
        <p class={`${STATE_MESSAGE_CLASS} text-(--archive-text-muted)`}>{homeNewsUnavailable}</p>
      {/if}
    </section>

    <section class="min-w-0" aria-labelledby="version-information-title">
      {@render sectionHeader("version-information-title", versionInfoTitle, null, null)}
      <div class="content-card-shell overflow-x-auto rounded-2xl p-2">
        <table class="w-full text-sm tabular-nums">
          <thead>
            <tr>
              <th class="px-3 pt-2 pb-1 text-start text-xs"></th>
              <th class="px-3 pt-2 pb-1 text-start text-xs" scope="col">{versionAppLabel}</th>
              <th class="px-3 pt-2 pb-1 text-start text-xs" scope="col">{versionDataLabel}</th>
              <th class="px-3 pt-2 pb-1 text-start text-xs" scope="col">{versionAssetLabel}</th>
            </tr>
          </thead>
          <tbody>
            {#each supportedRegions as region (region)}
              {@const versions = data.versionsByRegion[region] ?? null}
              <tr
                class={region === selectedRegion
                  ? "text-(--archive-text-strong) *:bg-primary/15 *:first:rounded-s-lg *:last:rounded-e-lg"
                  : "text-(--archive-text-muted)"}
                aria-current={region === selectedRegion ? "true" : undefined}
              >
                <th
                  scope="row"
                  class="px-3 py-2 text-start text-sm font-bold tracking-normal text-(--archive-text-strong)"
                  >{region.toUpperCase()}</th
                >
                <td class="px-3 py-2">{versions?.appVersion ?? "—"}</td>
                <td class="px-3 py-2">{getDisplayDataVersion(versions) ?? "—"}</td>
                <td class="px-3 py-2">{getDisplayAssetVersion(region, versions) ?? "—"}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <a
        class="card-hover-lift mt-3 flex min-h-11 items-center gap-3 rounded-xl border border-(--archive-border-subtle) px-4 py-3 text-sm font-bold text-(--archive-text-strong)"
        href={supportPageUrl}
      >
        <Icon icon="mdi:hand-heart" class="size-4 shrink-0 text-primary" aria-hidden="true" />
        {currentTranslate("shared.action.supportProject")}
        <Icon
          icon="mdi:arrow-right"
          class="ms-auto size-4 shrink-0 text-(--archive-text-muted) rtl:-scale-x-100"
          aria-hidden="true"
        />
      </a>
    </section>
  </div>
</section>

<svelte:head>
  <title>Sekai Viewer</title>
</svelte:head>

<footer
  class="mt-12 max-w-190 border-t border-(--archive-border-subtle) pt-5 text-xs/relaxed text-(--archive-text-muted)"
>
  <p class="text-sm font-semibold">{footerBrandLabel} · {footerDescription}</p>
  <p class="mt-1">{disclaimerText}</p>
</footer>

{#if iframeUrl}
  <dialog
    bind:this={iframeDialog}
    class="modal"
    onclose={() => (iframeUrl = null)}
    onclick={(event) => event.target === iframeDialog && iframeDialog?.close()}
  >
    <div class="modal-box max-w-5xl p-2 sm:p-4">
      <iframe
        title={currentTranslate("gameNews.internalFrameTitle")}
        src={iframeUrl}
        class="h-[75vh] w-full rounded-xl"
        sandbox="allow-scripts allow-forms allow-same-origin"
        referrerpolicy="no-referrer"
      ></iframe>
      <div class="modal-action">
        <button class="btn min-h-11" type="button" onclick={() => iframeDialog?.close()}
          >{currentTranslate("shared.action.close")}</button
        >
      </div>
    </div>
  </dialog>
{/if}
