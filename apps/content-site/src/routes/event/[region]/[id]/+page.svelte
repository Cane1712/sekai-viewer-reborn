<script lang="ts">
  import { browser, dev } from "$app/env";
  import { goto } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import EventDebugDialog from "#lib/components/shared/EventDebugDialog.svelte";
  import EventDetailBgmCard from "#lib/components/event/EventDetailBgmCard.svelte";
  import EventDetailDataCard, {
    type EventDetailDataSection
  } from "#lib/components/event/EventDetailDataCard.svelte";
  import EventDetailHero from "#lib/components/event/EventDetailHero.svelte";
  import EventDetailInfoCard from "#lib/components/event/EventDetailInfoCard.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import DetailPageSkeleton from "#lib/components/shared/DetailPageSkeleton.svelte";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import {
    EVENT_DETAIL_TABS,
    readEventDetailTab,
    withEventDetailTab,
    type EventDetailTab
  } from "#lib/event-detail-tab.js";
  import type { CountdownUnit, CurrentEventPhase } from "#lib/domain/current-event-stage.js";
  import { formatUnitFallbackLabel } from "#lib/domain/unit-profile.js";
  import { getEventTrackerHref } from "#lib/tools-site.js";
  import { getEventStoryReaderHref } from "#lib/media-lab-site.js";
  import { createPageTitle } from "#lib/page-title.js";
  import DiscordEmbedHead from "#lib/components/shared/DiscordEmbedHead.svelte";
  import { GalleryDialog } from "@platform/ui-shell";
  import {
    GALLERY_FORMAT_OPTIONS,
    createGalleryLabels,
    getEventGalleryItems
  } from "#lib/domain/detail-gallery.js";
  import type { PageProps } from "./$types";

  const detailTabs = EVENT_DETAIL_TABS;

  let { data }: PageProps = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common", "event", "error", "server"]);
  let translationRequestId = 0;
  let currentMessages = $state<Record<string, string>>(getInitialMessages());
  let currentTranslate = $derived(createI18nTranslator(data.uiLocale, currentMessages));
  const getInitialI18nText = (key: string): string =>
    createI18nTranslator(data.uiLocale, getInitialMessages())(key);
  let debugDialog: HTMLDialogElement | null = $state(null);
  let displayLocale = $state<string>("");
  let galleryOpen = $state(false);
  // The address as it stands, including a tab chosen through shallow routing.
  const getCurrentUrl = () => page.shallow?.url ?? page.url;
  let activeDetailTab = $state<EventDetailTab>(readEventDetailTab(getCurrentUrl().searchParams));
  let homeLabel = $state(getInitialI18nText("shared.shell.home"));
  let eventListTitle = $state(getInitialI18nText("navigation.events"));
  let startAtLabel = $state(getInitialI18nText("startAt"));
  let endAtLabel = $state(getInitialI18nText("endAt"));
  let idLabel = $state(getInitialI18nText("idLabel"));
  let nameLabel = $state(getInitialI18nText("nameLabel"));
  let unitLabel = $state(getInitialI18nText("shared.game.unit"));
  let mixedUnitLabel = $state(getInitialI18nText("shared.game.mixedUnit"));
  let eventTypeLabel = $state(getInitialI18nText("eventTypeLabel"));
  let eventBgmTitle = $state(getInitialI18nText("eventBgmTitle"));
  let audioPlayLabel = $state(getInitialI18nText("audioPlayLabel"));
  let audioPauseLabel = $state(getInitialI18nText("audioPauseLabel"));
  let audioDownloadLabel = $state(getInitialI18nText("audioDownloadLabel"));
  let audioVolumeLabel = $state(getInitialI18nText("audioVolumeLabel"));
  let audioSeekLabel = $state(getInitialI18nText("audioSeekLabel"));
  let audioUnavailableLabel = $state(getInitialI18nText("audioUnavailableLabel"));
  let audioLoadFailedLabel = $state(getInitialI18nText("audioLoadFailedLabel"));
  let audioDownloadStagePreparingLabel = $state(
    getInitialI18nText("audioDownloadStages.preparing")
  );
  let audioDownloadStageFetchingAudioLabel = $state(
    getInitialI18nText("audioDownloadStages.fetchingAudio")
  );
  let audioDownloadStageFetchingCoverLabel = $state(
    getInitialI18nText("audioDownloadStages.fetchingCover")
  );
  let audioDownloadStageWritingMetadataLabel = $state(
    getInitialI18nText("audioDownloadStages.writingMetadata")
  );
  let audioDownloadStageFinalizingLabel = $state(
    getInitialI18nText("audioDownloadStages.finalizing")
  );
  let audioDownloadStageReadyLabel = $state(getInitialI18nText("audioDownloadStages.ready"));
  let audioDownloadStageFailedLabel = $state(getInitialI18nText("shared.status.downloadFailed"));
  let audioDownloadStageCancelledLabel = $state(
    getInitialI18nText("shared.status.downloadCancelled")
  );
  let audioDownloadCloseLabel = $state(getInitialI18nText("audioDownloadCloseLabel"));
  let bannerAltSuffix = $state(getInitialI18nText("bannerAltSuffix"));
  let imageUnavailableLabel = $state(getInitialI18nText("imageUnavailable"));
  let noEventLabel = $state(getInitialI18nText("noCurrentEventData"));
  let eventTrackerLabel = $state(getInitialI18nText("shared.shell.eventTracker"));
  let eventStoryReaderLabel = $state(getInitialI18nText("eventStoryReaderLink"));
  let eventTitlePrefix = $state(getInitialI18nText("pageTitle.eventPrefix"));
  let bannerTabLabel = $state(getInitialI18nText("assetTab.banner"));
  let titleTabLabel = $state(getInitialI18nText("eventAssetTabs.title"));
  let backgroundTabLabel = $state(getInitialI18nText("assetTab.background"));
  let charactersTabLabel = $state(getInitialI18nText("eventAssetTabs.characters"));
  let eventInfoTitle = $state(getInitialI18nText("eventInfoTitle"));
  let eventTabOverviewLabel = $state(getInitialI18nText("eventTab.overview"));
  let currentEventLabel = $state(getInitialI18nText("eventListCurrentEvent"));
  let upcomingEventLabel = $state(getInitialI18nText("eventStatus.upcoming"));
  let endedEventLabel = $state(getInitialI18nText("eventEnded"));
  let countdownEndsInLabel = $state(getInitialI18nText("shared.game.countdown.endsIn"));
  let countdownStartsInLabel = $state(getInitialI18nText("shared.game.countdown.startsIn"));
  let dayLabel = $state(getInitialI18nText("shared.time.day"));
  let hourLabel = $state(getInitialI18nText("shared.time.hour"));
  let minuteLabel = $state(getInitialI18nText("shared.time.minute"));
  let secondLabel = $state(getInitialI18nText("shared.time.second"));
  let debugEventJsonButtonLabel = $state(getInitialI18nText("debugJsonButton"));
  let debugEventJsonTitle = $state(getInitialI18nText("debugEventJsonTitle"));
  let closeLabel = $state(getInitialI18nText("shared.action.close"));
  let galleryButtonLabel = $state(getInitialI18nText("gallery.button"));
  let galleryTitle = $state(getInitialI18nText("gallery.title"));
  let galleryLabels = $state(createGalleryLabels(getInitialI18nText));
  let detailLoadingLabel = $state(getInitialI18nText("detailLoading"));
  let bannerCharacterLabel = $state(getInitialI18nText("bannerCharacterLabel"));
  let internalResourceCodeLabel = $state(getInitialI18nText("internalResourceCodeLabel"));
  let eventBonusCharacterLabel = $state(getInitialI18nText("eventBonusCharacterLabel"));
  let eventAnyCharacterLabel = $state(getInitialI18nText("eventAnyCharacterLabel"));
  let eventRarityBonusLabel = $state(getInitialI18nText("eventRarityBonusLabel"));
  let eventRarityLabel = $state(getInitialI18nText("shared.game.rarity"));
  let eventFeaturedCardsTitle = $state(getInitialI18nText("eventFeaturedCardsTitle"));
  let eventFeaturedCardBonusLabel = $state(getInitialI18nText("eventFeaturedCardBonusLabel"));
  let eventFeaturedCardBonusShortLabel = $state(
    getInitialI18nText("eventFeaturedCardBonusShortLabel")
  );
  let eventLeaderBonusLabel = $state(getInitialI18nText("eventLeaderBonusLabel"));
  let eventLeaderBonusShortLabel = $state(getInitialI18nText("eventLeaderBonusShortLabel"));
  let eventCardIdLabel = $state(getInitialI18nText("eventCardIdLabel"));
  let eventCardImageAltSuffix = $state(getInitialI18nText("eventCardImageAltSuffix"));
  let eventMusicJacketAltSuffix = $state(getInitialI18nText("eventMusicJacketAltSuffix"));
  let eventMasterRankLabel = $state(getInitialI18nText("eventMasterRankLabel"));
  let eventCardAttrAnyLabel = $state(getInitialI18nText("eventCardAttrAnyLabel"));
  let eventBonusRateLabel = $state(getInitialI18nText("eventBonusRateLabel"));
  let eventMusicsLabel = $state(getInitialI18nText("eventMusicsLabel"));
  let eventRankingRewardsTitle = $state(getInitialI18nText("eventRankingRewardsTitle"));
  let eventRankingRewardTopLabel = $state(getInitialI18nText("eventRankingRewardTopLabel"));
  let eventRankingRewardBorderLabel = $state(getInitialI18nText("eventRankingRewardBorderLabel"));
  let eventRankingRewardsShowMoreLabel = $state(
    getInitialI18nText("eventRankingRewardsShowMoreLabel")
  );
  let eventRankingRewardsShowLessLabel = $state(
    getInitialI18nText("eventRankingRewardsShowLessLabel")
  );
  let rankingRewardsLoadingLabel = $state(getInitialI18nText("rankingRewardsLoadingLabel"));
  let rankingRewardsLoadErrorLabel = $state(getInitialI18nText("rankingRewardsLoadErrorLabel"));
  let eventVirtualLiveTitle = $state(getInitialI18nText("eventVirtualLiveTitle"));
  let eventNoDataLabel = $state(getInitialI18nText("eventNoDataLabel"));

  $effect(() => {
    displayLocale = data.uiLocale;
    const translate = createI18nTranslator(data.uiLocale, currentMessages);
    applyTranslations(translate);
  });

  $effect(() => {
    const requestId = ++translationRequestId;
    const messagesOrPromise = data.i18nMessages;
    if (!browser) {
      return;
    }

    void refreshTranslations(data.uiLocale, messagesOrPromise, requestId);
  });

  const applyTranslations = (translate: (key: string) => string): void => {
    homeLabel = translate("shared.shell.home");
    eventListTitle = translate("navigation.events");
    startAtLabel = translate("startAt");
    endAtLabel = translate("endAt");
    idLabel = translate("idLabel");
    nameLabel = translate("nameLabel");
    unitLabel = translate("shared.game.unit");
    mixedUnitLabel = translate("shared.game.mixedUnit");
    eventTypeLabel = translate("eventTypeLabel");
    eventBgmTitle = translate("eventBgmTitle");
    audioPlayLabel = translate("audioPlayLabel");
    audioPauseLabel = translate("audioPauseLabel");
    audioDownloadLabel = translate("audioDownloadLabel");
    audioVolumeLabel = translate("audioVolumeLabel");
    audioSeekLabel = translate("audioSeekLabel");
    audioUnavailableLabel = translate("audioUnavailableLabel");
    audioLoadFailedLabel = translate("audioLoadFailedLabel");
    audioDownloadStagePreparingLabel = translate("audioDownloadStages.preparing");
    audioDownloadStageFetchingAudioLabel = translate("audioDownloadStages.fetchingAudio");
    audioDownloadStageFetchingCoverLabel = translate("audioDownloadStages.fetchingCover");
    audioDownloadStageWritingMetadataLabel = translate("audioDownloadStages.writingMetadata");
    audioDownloadStageFinalizingLabel = translate("audioDownloadStages.finalizing");
    audioDownloadStageReadyLabel = translate("audioDownloadStages.ready");
    audioDownloadStageFailedLabel = translate("shared.status.downloadFailed");
    audioDownloadStageCancelledLabel = translate("shared.status.downloadCancelled");
    audioDownloadCloseLabel = translate("audioDownloadCloseLabel");
    bannerAltSuffix = translate("bannerAltSuffix");
    imageUnavailableLabel = translate("imageUnavailable");
    noEventLabel = translate("noCurrentEventData");
    eventTrackerLabel = translate("shared.shell.eventTracker");
    eventStoryReaderLabel = translate("eventStoryReaderLink");
    eventTitlePrefix = translate("pageTitle.eventPrefix");
    bannerTabLabel = translate("assetTab.banner");
    titleTabLabel = translate("eventAssetTabs.title");
    backgroundTabLabel = translate("assetTab.background");
    charactersTabLabel = translate("eventAssetTabs.characters");
    eventInfoTitle = translate("eventInfoTitle");
    eventTabOverviewLabel = translate("eventTab.overview");
    currentEventLabel = translate("eventListCurrentEvent");
    upcomingEventLabel = translate("eventStatus.upcoming");
    endedEventLabel = translate("eventEnded");
    countdownEndsInLabel = translate("shared.game.countdown.endsIn");
    countdownStartsInLabel = translate("shared.game.countdown.startsIn");
    dayLabel = translate("shared.time.day");
    hourLabel = translate("shared.time.hour");
    minuteLabel = translate("shared.time.minute");
    secondLabel = translate("shared.time.second");
    debugEventJsonButtonLabel = translate("debugJsonButton");
    debugEventJsonTitle = translate("debugEventJsonTitle");
    closeLabel = translate("shared.action.close");
    galleryButtonLabel = translate("gallery.button");
    galleryTitle = translate("gallery.title");
    galleryLabels = createGalleryLabels(translate);
    detailLoadingLabel = translate("detailLoading");
    bannerCharacterLabel = translate("bannerCharacterLabel");
    internalResourceCodeLabel = translate("internalResourceCodeLabel");
    eventBonusCharacterLabel = translate("eventBonusCharacterLabel");
    eventAnyCharacterLabel = translate("eventAnyCharacterLabel");
    eventRarityBonusLabel = translate("eventRarityBonusLabel");
    eventRarityLabel = translate("shared.game.rarity");
    eventFeaturedCardsTitle = translate("eventFeaturedCardsTitle");
    eventFeaturedCardBonusLabel = translate("eventFeaturedCardBonusLabel");
    eventFeaturedCardBonusShortLabel = translate("eventFeaturedCardBonusShortLabel");
    eventLeaderBonusLabel = translate("eventLeaderBonusLabel");
    eventLeaderBonusShortLabel = translate("eventLeaderBonusShortLabel");
    eventCardIdLabel = translate("eventCardIdLabel");
    eventCardImageAltSuffix = translate("eventCardImageAltSuffix");
    eventMusicJacketAltSuffix = translate("eventMusicJacketAltSuffix");
    eventMasterRankLabel = translate("eventMasterRankLabel");
    eventCardAttrAnyLabel = translate("eventCardAttrAnyLabel");
    eventBonusRateLabel = translate("eventBonusRateLabel");
    eventMusicsLabel = translate("eventMusicsLabel");
    eventRankingRewardsTitle = translate("eventRankingRewardsTitle");
    eventRankingRewardTopLabel = translate("eventRankingRewardTopLabel");
    eventRankingRewardBorderLabel = translate("eventRankingRewardBorderLabel");
    eventRankingRewardsShowMoreLabel = translate("eventRankingRewardsShowMoreLabel");
    eventRankingRewardsShowLessLabel = translate("eventRankingRewardsShowLessLabel");
    rankingRewardsLoadingLabel = translate("rankingRewardsLoadingLabel");
    rankingRewardsLoadErrorLabel = translate("rankingRewardsLoadErrorLabel");
    eventVirtualLiveTitle = translate("eventVirtualLiveTitle");
    eventNoDataLabel = translate("eventNoDataLabel");
  };

  const refreshTranslations = async (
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
    const locale = localeValue;
    applyTranslations(createI18nTranslator(locale, messages));
    currentMessages = messages;
  };

  // The address owns the tab: Back and Forward return to the tab a card or song was opened from,
  // and another event or region (whose links carry no tab) starts on Overview.
  $effect.pre(() => {
    void data.region;
    void data.eventId;
    activeDetailTab = readEventDetailTab(getCurrentUrl().searchParams);
  });

  // The gallery shows one item's images: close it for another item or region.
  $effect.pre(() => {
    void data.region;
    void data.eventId;
    galleryOpen = false;
  });

  const getStatusLabels = (): Record<CurrentEventPhase, string> => ({
    ongoing: currentEventLabel,
    upcoming: upcomingEventLabel,
    ended: endedEventLabel
  });
  const getTimeUnitLabels = (): Record<CountdownUnit, string> => ({
    day: dayLabel,
    hour: hourLabel,
    minute: minuteLabel,
    second: secondLabel
  });
  const getDetailTabLabel = (tab: EventDetailTab): string =>
    tab === "overview"
      ? eventTabOverviewLabel
      : tab === "cards"
        ? eventFeaturedCardsTitle
        : tab === "musics"
          ? eventMusicsLabel
          : eventRankingRewardsTitle;
  const detailTabId = (tab: EventDetailTab): string => `event-detail-tab-${tab}`;
  const detailPanelId = (tab: EventDetailTab): string => `event-detail-panel-${tab}`;
  // Replaces the history entry instead of adding one, so switching tabs never makes Back step
  // through tabs; the shallow navigation reloads no data and keeps the mounted panels playing.
  const selectDetailTab = (tab: EventDetailTab): void => {
    if (tab === activeDetailTab) return;
    activeDetailTab = tab;
    void goto(withEventDetailTab(getCurrentUrl(), tab), { shallow: true, replace: true });
  };
  const handleDetailTabKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, detailTabs.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = detailTabs[nextIndex]!;
    selectDetailTab(nextTab);
    document.getElementById(detailTabId(nextTab))?.focus();
  };

  const openDebugDialog = (): void => {
    debugDialog?.showModal();
  };

  const regionDisplayOrder: SupportedRegion[] = ["jp", "en", "tw", "kr", "cn"];
  const getRegionOptions = (availableRegions: SupportedRegion[]): SupportedRegion[] =>
    regionDisplayOrder.filter(
      (regionOption) => availableRegions.includes(regionOption) || regionOption === data.region
    );
  const hasAlternativeRegion = (availableRegions: SupportedRegion[]): boolean =>
    availableRegions.some((regionOption) => regionOption !== data.region);
  const getUnavailableError = (availableRegions: SupportedRegion[]): string =>
    hasAlternativeRegion(availableRegions)
      ? currentTranslate("eventUnavailableInCurrentRegion")
      : currentTranslate("failedToLoadEventData");
  const getEventBgmDownloadHref = (format: "mp3" | "wav"): string =>
    `${resolve("/event/[region]/[id]/bgm", { region: data.region, id: data.eventId })}?format=${encodeURIComponent(format)}`;
  const getEventBgmProgressHref = (): string =>
    resolve("/event/[region]/[id]/bgm/progress", { region: data.region, id: data.eventId });
  const getEventListHref = (): string => resolve("/events/[region]", { region: data.region });
  const eventTrackerHref = $derived(getEventTrackerHref(data.region, data.eventId));
  const eventStoryReaderHref = $derived(getEventStoryReaderHref(data.region, data.eventId));
  const getEventBreadcrumbItems = (currentLabel: string) => [
    {
      label: homeLabel,
      href: resolve("/")
    },
    {
      label: eventListTitle,
      href: getEventListHref()
    },
    {
      label: currentLabel
    }
  ];
  const getRegionBadgeOptions = (regionOptions: SupportedRegion[]): RegionBadgeOption[] =>
    regionOptions.map((regionOption) =>
      regionOption === data.region
        ? {
            key: regionOption,
            label: regionOption.toUpperCase(),
            active: true
          }
        : {
            key: regionOption,
            label: regionOption.toUpperCase(),
            href: resolve("/event/[region]/[id]", { region: regionOption, id: data.eventId }),
            active: false
          }
    );
  const getCurrentRegionBadgeOption = (): RegionBadgeOption[] => [
    {
      key: data.region,
      label: data.region.toUpperCase(),
      active: true
    }
  ];
  const getDisplayUnitName = (
    unitProfiles: Record<string, string>,
    unit: string | null | undefined
  ): string | null => {
    if (!unit) {
      return null;
    }

    const normalizedUnit = unit.trim().toLowerCase();
    return normalizedUnit === "none" || normalizedUnit === "-"
      ? mixedUnitLabel
      : (unitProfiles[normalizedUnit] ?? formatUnitFallbackLabel(normalizedUnit));
  };
</script>

<svelte:head>
  {#if data.seo}
    <DiscordEmbedHead seo={data.seo} />
  {:else}
    {#await data.eventPayload}
      <title>{createPageTitle(`${eventTitlePrefix} ${data.eventId}`)}</title>
    {:then payload}
      <title
        >{payload.event
          ? createPageTitle(payload.event.title, currentTranslate("navigation.events"))
          : createPageTitle(`${eventTitlePrefix} ${data.eventId}`)}</title
      >
      {#if !payload.event}<meta name="robots" content="noindex" />{/if}
    {/await}
  {/if}
</svelte:head>

<section use:swipeRegion class="content-page-shell gap-4 px-2 pb-6 sm:px-4">
  {#await data.eventPayload}
    <PageHeader
      breadcrumbs={getEventBreadcrumbItems(`${eventTitlePrefix} ${data.eventId}`)}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}
        <RegionBadgeSwitch options={getCurrentRegionBadgeOption()} />
      {/snippet}
    </PageHeader>

    <DetailPageSkeleton kind="event" />
  {:then payload}
    <PageHeader
      breadcrumbs={getEventBreadcrumbItems(
        payload.event?.title ?? `${eventTitlePrefix} ${data.eventId}`
      )}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}
        {#if dev && payload.debugEventJson}
          <button type="button" class="btn btn-outline btn-sm min-h-11" onclick={openDebugDialog}>
            {debugEventJsonButtonLabel}
          </button>
        {/if}
        {#await data.availableRegions then availableRegions}
          <RegionBadgeSwitch options={getRegionBadgeOptions(getRegionOptions(availableRegions))} />
        {/await}
      {/snippet}
    </PageHeader>

    {#if payload.error}
      <div class="alert alert-error">{currentTranslate(payload.error)}</div>
    {/if}

    {#if payload.event}
      {@const event = payload.event}
      {@const galleryItems = getEventGalleryItems(event, data.region, {
        banner: bannerTabLabel,
        title: titleTabLabel,
        background: backgroundTabLabel,
        characters: charactersTabLabel,
        bannerAltSuffix
      })}
      {#snippet eventData(sections: EventDetailDataSection[], hideTitle = false)}
        <EventDetailDataCard
          {sections}
          {hideTitle}
          {event}
          region={data.region}
          relatedData={payload.relatedData}
          {displayLocale}
          bonusCharacterLabel={eventBonusCharacterLabel}
          anyCharacterLabel={eventAnyCharacterLabel}
          rarityBonusLabel={eventRarityBonusLabel}
          rarityLabel={eventRarityLabel}
          featuredCardsTitle={eventFeaturedCardsTitle}
          featuredCardBonusLabel={eventFeaturedCardBonusLabel}
          featuredCardBonusShortLabel={eventFeaturedCardBonusShortLabel}
          leaderBonusLabel={eventLeaderBonusLabel}
          leaderBonusShortLabel={eventLeaderBonusShortLabel}
          cardIdLabel={eventCardIdLabel}
          {imageUnavailableLabel}
          cardImageAltSuffix={eventCardImageAltSuffix}
          musicJacketAltSuffix={eventMusicJacketAltSuffix}
          masterRankLabel={eventMasterRankLabel}
          cardAttrAnyLabel={eventCardAttrAnyLabel}
          bonusRateLabel={eventBonusRateLabel}
          {eventMusicsLabel}
          rankingRewardsTitle={eventRankingRewardsTitle}
          honorBonusesTitle={currentTranslate("eventHonorBonusesTitle")}
          honorBonusesLoadFailed={payload.relatedData?.honorBonusesLoadFailed ?? false}
          honorBonusesUnavailableLabel={currentTranslate("eventHonorBonusesUnavailable")}
          honorBonusHonorLabel={currentTranslate("eventHonorBonusHonorLabel")}
          honorRewardLabel={currentTranslate("eventHonorRewardLabel")}
          bondsHonorRewardLabel={currentTranslate("eventBondsHonorRewardLabel")}
          rankingRewardTopLabel={eventRankingRewardTopLabel}
          rankingRewardBorderLabel={eventRankingRewardBorderLabel}
          rankingRewardsShowMoreLabel={eventRankingRewardsShowMoreLabel}
          rankingRewardsShowLessLabel={eventRankingRewardsShowLessLabel}
          virtualLiveTitle={eventVirtualLiveTitle}
          noDataLabel={eventNoDataLabel}
          {rankingRewardsLoadingLabel}
          {rankingRewardsLoadErrorLabel}
        />
      {/snippet}

      <EventDetailHero
        {event}
        region={data.region}
        uiLocale={displayLocale || data.uiLocale}
        labels={{
          status: getStatusLabels(),
          endsIn: countdownEndsInLabel,
          startsIn: countdownStartsInLabel,
          timeUnits: getTimeUnitLabels()
        }}
        gallery={galleryItems.length > 0
          ? { label: galleryButtonLabel, onclick: () => (galleryOpen = true) }
          : null}
      />

      {#if galleryItems.length > 0}
        <GalleryDialog
          bind:open={galleryOpen}
          title={event.title}
          eyebrow={galleryTitle}
          items={galleryItems}
          formatOptions={GALLERY_FORMAT_OPTIONS}
          labels={galleryLabels}
        />
      {/if}

      <div
        role="tablist"
        aria-label={event.title}
        class="tabs tabs-border flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle)"
        data-swipe-region-skip
      >
        {#each detailTabs as tab, index (tab)}
          <button
            id={detailTabId(tab)}
            type="button"
            role="tab"
            aria-selected={activeDetailTab === tab}
            aria-controls={detailPanelId(tab)}
            tabindex={activeDetailTab === tab ? 0 : -1}
            class={`tab min-h-11 shrink-0 px-4 font-semibold ${activeDetailTab === tab ? "tab-active text-(--archive-text-strong)" : "text-(--archive-text-muted)"}`}
            onclick={() => selectDetailTab(tab)}
            onkeydown={(keyEvent) => handleDetailTabKeydown(keyEvent, index)}
          >
            {getDetailTabLabel(tab)}
          </button>
        {/each}
      </div>

      <!-- Panels stay mounted while hidden, so loaded rewards and the BGM player survive a tab switch. -->
      <div
        id={detailPanelId("overview")}
        role="tabpanel"
        aria-labelledby={detailTabId("overview")}
        tabindex="0"
        hidden={activeDetailTab !== "overview"}
        class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start"
      >
        <div class="flex min-w-0 flex-col gap-4">
          {@render eventData(["bonuses"])}
        </div>

        <div class="flex min-w-0 flex-col gap-4">
          {#await data.unitProfiles}
            <div
              class="card content-card-shell shadow-sm"
              role="status"
              aria-busy="true"
              aria-label={detailLoadingLabel}
            >
              <div class="card-body gap-4 p-3 sm:p-5" aria-hidden="true">
                <div class="skeleton h-4 w-2/5 rounded"></div>
                <div class="space-y-2">
                  <div class="skeleton h-16 rounded-lg"></div>
                  <div class="skeleton h-16 rounded-lg"></div>
                  <div class="skeleton h-16 rounded-lg"></div>
                  <div class="skeleton h-16 rounded-lg"></div>
                </div>
              </div>
            </div>
          {:then unitProfiles}
            <EventDetailInfoCard
              translate={currentTranslate}
              {event}
              region={data.region}
              {displayLocale}
              title={eventInfoTitle}
              {idLabel}
              {internalResourceCodeLabel}
              {nameLabel}
              {unitLabel}
              {mixedUnitLabel}
              {unitProfiles}
              {eventTypeLabel}
              {startAtLabel}
              {endAtLabel}
              {bannerCharacterLabel}
              {eventTrackerHref}
              {eventTrackerLabel}
              {eventStoryReaderHref}
              {eventStoryReaderLabel}
            />
          {/await}
          {#await data.unitProfiles}
            <div
              class="card content-card-shell shadow-sm"
              role="status"
              aria-busy="true"
              aria-label={detailLoadingLabel}
            >
              <div class="card-body gap-4 p-3 sm:p-5" aria-hidden="true">
                <div class="skeleton h-4 w-2/5 rounded"></div>
                <div class="skeleton h-24 rounded-[1.75rem] sm:h-28"></div>
              </div>
            </div>
          {:then unitProfiles}
            <EventDetailBgmCard
              {event}
              region={data.region}
              title={eventBgmTitle}
              unitName={getDisplayUnitName(unitProfiles, event.unit) ?? ""}
              bgmDownloadHref={getEventBgmDownloadHref}
              bgmProgressHref={getEventBgmProgressHref()}
              downloadProgressMessages={{
                preparing: audioDownloadStagePreparingLabel,
                fetchingAudio: audioDownloadStageFetchingAudioLabel,
                fetchingCover: audioDownloadStageFetchingCoverLabel,
                writingMetadata: audioDownloadStageWritingMetadataLabel,
                finalizing: audioDownloadStageFinalizingLabel,
                ready: audioDownloadStageReadyLabel,
                failed: audioDownloadStageFailedLabel,
                cancelled: audioDownloadStageCancelledLabel
              }}
              playLabel={audioPlayLabel}
              pauseLabel={audioPauseLabel}
              downloadLabel={audioDownloadLabel}
              downloadCloseLabel={audioDownloadCloseLabel}
              volumeLabel={audioVolumeLabel}
              seekLabel={audioSeekLabel}
              unavailableLabel={audioUnavailableLabel}
              errorLabel={audioLoadFailedLabel}
            />
          {/await}
          {@render eventData(["virtualLive"])}
        </div>
      </div>

      <div
        id={detailPanelId("cards")}
        role="tabpanel"
        aria-labelledby={detailTabId("cards")}
        tabindex="0"
        hidden={activeDetailTab !== "cards"}
      >
        {@render eventData(["cards"], true)}
      </div>

      <div
        id={detailPanelId("musics")}
        role="tabpanel"
        aria-labelledby={detailTabId("musics")}
        tabindex="0"
        hidden={activeDetailTab !== "musics"}
      >
        {@render eventData(["musics"], true)}
      </div>

      <div
        id={detailPanelId("rewards")}
        role="tabpanel"
        aria-labelledby={detailTabId("rewards")}
        tabindex="0"
        hidden={activeDetailTab !== "rewards"}
      >
        {@render eventData(["rewards"], true)}
      </div>
    {:else if !payload.error}
      {#await data.availableRegions}
        <div class="alert">
          <span class="loading loading-spinner loading-sm"></span>
          {noEventLabel}
        </div>
      {:then availableRegions}
        <div class="alert alert-error">{getUnavailableError(availableRegions)}</div>
      {/await}
    {/if}

    {#if dev && payload.debugEventJson}
      <EventDebugDialog
        bind:dialog={debugDialog}
        title={debugEventJsonTitle}
        {closeLabel}
        json={payload.debugEventJson}
      />
    {/if}
  {/await}
</section>
