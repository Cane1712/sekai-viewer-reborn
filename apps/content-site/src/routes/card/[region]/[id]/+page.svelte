<script lang="ts">
  import { browser, dev } from "$app/env";
  import { refreshAll } from "$app/navigation";
  import { resolve } from "$app/paths";
  import { page } from "$app/state";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import { getCardListViewFromSearchParams, withCardListView } from "#lib/card-list-view.js";
  import CardDetailEpisodesCard from "#lib/components/card/CardDetailEpisodesCard.svelte";
  import CardDetailEventsCard from "#lib/components/card/CardDetailEventsCard.svelte";
  import CardDetailGachaCard from "#lib/components/card/CardDetailGachaCard.svelte";
  import CardDetailHero, { type CardAssetTab } from "#lib/components/card/CardDetailHero.svelte";
  import { createGalleryLabels } from "#lib/domain/detail-gallery.js";
  import CardDetailInfoCard from "#lib/components/card/CardDetailInfoCard.svelte";
  import CardDetailSkillCard from "#lib/components/card/CardDetailSkillCard.svelte";
  import CardDetailStatsCard from "#lib/components/card/CardDetailStatsCard.svelte";
  import { createCardFrameLabels } from "#lib/components/card/card-presentation.js";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import EventDebugDialog from "#lib/components/shared/EventDebugDialog.svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import DetailPageSkeleton from "#lib/components/shared/DetailPageSkeleton.svelte";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import { createPageTitle } from "#lib/page-title.js";
  import DiscordEmbedHead from "#lib/components/shared/DiscordEmbedHead.svelte";
  import type { PageData } from "./$types";

  type CardDetailTab = "overview" | "stats" | "episodes" | "related";
  const detailTabs: CardDetailTab[] = ["overview", "stats", "episodes", "related"];

  let { data }: { data: PageData } = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common", "card", "event", "error", "server"]);
  let translationRequestId = 0;
  let currentMessages = $state<Record<string, string>>(getInitialMessages());
  let currentTranslate = $derived(createI18nTranslator(data.uiLocale, currentMessages));
  const getInitialI18nText = (key: string): string =>
    createI18nTranslator(data.uiLocale, getInitialMessages())(key);

  let debugDialog: HTMLDialogElement | null = $state(null);
  let displayLocale = $state("");
  // This one is a $derived because sveltekit reuses the component and the data may change.
  let activeAssetTab = $derived<CardAssetTab>(data.trained ? "trained" : "normal");
  let activeDetailTab = $state<CardDetailTab>("overview");
  let cardFrameLabels = $derived(createCardFrameLabels(currentTranslate));
  let homeLabel = $state(getInitialI18nText("shared.shell.home"));
  let cardListTitle = $state(getInitialI18nText("navigation.cards"));
  let pageTitlePrefix = $state(getInitialI18nText("pageTitle.cardPrefix"));
  let imageUnavailableLabel = $state(getInitialI18nText("imageUnavailable"));
  let closeLabel = $state(getInitialI18nText("shared.action.close"));
  let cardImageAltSuffix = $state(getInitialI18nText("cardImageAltSuffix"));
  let cardArtEnlargeLabel = $state(getInitialI18nText("cardArtEnlarge"));
  let cardArtVersionLabel = $state(getInitialI18nText("cardArtVersion"));
  let noCardLabel = $state(getInitialI18nText("noCardData"));
  let debugCardJsonButtonLabel = $state(getInitialI18nText("debugJsonButton"));
  let debugCardJsonTitle = $state(getInitialI18nText("debugCardJsonTitle"));
  let internalResourceCodeLabel = $state(getInitialI18nText("internalResourceCodeLabel"));
  let normalLabel = $state(getInitialI18nText("cardAssetTabs.normal"));
  let trainedLabel = $state(getInitialI18nText("cardAssetTabs.trained"));
  let galleryButtonLabel = $state(getInitialI18nText("cardGallery.button"));
  let galleryTitle = $state(getInitialI18nText("cardGallery.title"));
  let galleryLabels = $state(createGalleryLabels(getInitialI18nText));
  let galleryLoadingLabel = $state(getInitialI18nText("cardGallery.loading"));
  let galleryThumbnailLabel = $state(getInitialI18nText("cardGallery.asset.thumbnail"));
  let gallerySmallLabel = $state(getInitialI18nText("cardGallery.asset.small"));
  let galleryFullLabel = $state(getInitialI18nText("cardGallery.asset.full"));
  let galleryCutoutLabel = $state(getInitialI18nText("cardGallery.asset.cutout"));
  let galleryCutoutTrimmedLabel = $state(getInitialI18nText("cardGallery.asset.cutoutTrimmed"));
  let galleryGachaLabel = $state(getInitialI18nText("cardGallery.asset.gacha"));
  let cardInfoTitle = $state(getInitialI18nText("cardInfoTitle"));
  let supportUnitLabel = $state(getInitialI18nText("supportUnitLabel"));
  let typeLabel = $state(getInitialI18nText("typeLabel"));
  let releaseAtLabel = $state(getInitialI18nText("releaseAtLabel"));
  let gachaPhraseLabel = $state(getInitialI18nText("gachaPhraseLabel"));
  let audioPlayLabel = $state(getInitialI18nText("audioPlayLabel"));
  let audioLoadFailedLabel = $state(getInitialI18nText("audioLoadFailedLabel"));
  let cardSkillTitle = $state(getInitialI18nText("shared.game.skill"));
  let skillLevelLabel = $state(getInitialI18nText("skillLevelLabel"));
  let durationLabel = $state(getInitialI18nText("durationLabel"));
  let effectValueLabel = $state(getInitialI18nText("effectValueLabel"));
  let noSkillLabel = $state(getInitialI18nText("noSkillLabel"));
  let cardStatsTitle = $state(getInitialI18nText("cardStatsTitle"));
  let levelLabel = $state(getInitialI18nText("levelLabel"));
  let performanceLabel = $state(getInitialI18nText("performanceLabel"));
  let techniqueLabel = $state(getInitialI18nText("techniqueLabel"));
  let staminaLabel = $state(getInitialI18nText("staminaLabel"));
  let totalLabel = $state(getInitialI18nText("totalLabel"));
  let bonusSumLabel = $state(getInitialI18nText("bonusSumLabel"));
  let specialTrainingBonusLabel = $state(getInitialI18nText("specialTrainingBonusLabel"));
  let episodeBonusLabel = $state(getInitialI18nText("episodeBonusLabel"));
  let masterRankBonusLabel = $state(getInitialI18nText("masterRankBonusLabel"));
  let noStatsLabel = $state(getInitialI18nText("noStatsLabel"));
  let cardEpisodesTitle = $state(getInitialI18nText("cardEpisodesTitle"));
  let releaseConditionLabel = $state(getInitialI18nText("releaseConditionLabel"));
  let costsLabel = $state(getInitialI18nText("costsLabel"));
  let rewardsLabel = $state(getInitialI18nText("rewardsLabel"));
  let noEpisodesLabel = $state(getInitialI18nText("noEpisodesLabel"));
  let episodeStoryReaderLabel = $state(getInitialI18nText("cardEpisodeStoryReaderLink"));
  let sectionLoadFailedLabel = $state(getInitialI18nText("detailSectionLoadFailed"));
  let retryLabel = $state(getInitialI18nText("shared.action.retry"));
  let cardRelatedEventsTitle = $state(getInitialI18nText("cardRelatedEventsTitle"));
  let cardTabOverviewLabel = $state(getInitialI18nText("cardTab.overview"));
  let cardTabRelatedLabel = $state(getInitialI18nText("cardTab.related"));
  let noRelatedEventsLabel = $state(getInitialI18nText("noRelatedEventsLabel"));
  let noRelatedGachaLabel = $state(getInitialI18nText("noRelatedGachaLabel"));
  let cardGachaBannersTitle = $state(getInitialI18nText("cardGachaBannersTitle"));
  let showAllGachaLabel = $state(getInitialI18nText("showAllGachaLabel"));
  let relatedEventBonusLabel = $state(getInitialI18nText("relatedEventBonusLabel"));
  let relatedEventStoryLabel = $state(getInitialI18nText("relatedEventStoryLabel"));

  const applyTranslations = (translate: (key: string) => string): void => {
    homeLabel = translate("shared.shell.home");
    cardListTitle = translate("navigation.cards");
    pageTitlePrefix = translate("pageTitle.cardPrefix");
    imageUnavailableLabel = translate("imageUnavailable");
    closeLabel = translate("shared.action.close");
    cardImageAltSuffix = translate("cardImageAltSuffix");
    cardArtEnlargeLabel = translate("cardArtEnlarge");
    cardArtVersionLabel = translate("cardArtVersion");
    noCardLabel = translate("noCardData");
    debugCardJsonButtonLabel = translate("debugJsonButton");
    debugCardJsonTitle = translate("debugCardJsonTitle");
    internalResourceCodeLabel = translate("internalResourceCodeLabel");
    normalLabel = translate("cardAssetTabs.normal");
    trainedLabel = translate("cardAssetTabs.trained");
    galleryButtonLabel = translate("cardGallery.button");
    galleryTitle = translate("cardGallery.title");
    galleryLabels = createGalleryLabels(translate);
    galleryLoadingLabel = translate("cardGallery.loading");
    galleryThumbnailLabel = translate("cardGallery.asset.thumbnail");
    gallerySmallLabel = translate("cardGallery.asset.small");
    galleryFullLabel = translate("cardGallery.asset.full");
    galleryCutoutLabel = translate("cardGallery.asset.cutout");
    galleryCutoutTrimmedLabel = translate("cardGallery.asset.cutoutTrimmed");
    galleryGachaLabel = translate("cardGallery.asset.gacha");
    cardInfoTitle = translate("cardInfoTitle");
    supportUnitLabel = translate("supportUnitLabel");
    typeLabel = translate("typeLabel");
    releaseAtLabel = translate("releaseAtLabel");
    gachaPhraseLabel = translate("gachaPhraseLabel");
    audioPlayLabel = translate("audioPlayLabel");
    audioLoadFailedLabel = translate("audioLoadFailedLabel");
    cardSkillTitle = translate("shared.game.skill");
    skillLevelLabel = translate("skillLevelLabel");
    durationLabel = translate("durationLabel");
    effectValueLabel = translate("effectValueLabel");
    noSkillLabel = translate("noSkillLabel");
    cardStatsTitle = translate("cardStatsTitle");
    levelLabel = translate("levelLabel");
    performanceLabel = translate("performanceLabel");
    techniqueLabel = translate("techniqueLabel");
    staminaLabel = translate("staminaLabel");
    totalLabel = translate("totalLabel");
    bonusSumLabel = translate("bonusSumLabel");
    specialTrainingBonusLabel = translate("specialTrainingBonusLabel");
    episodeBonusLabel = translate("episodeBonusLabel");
    masterRankBonusLabel = translate("masterRankBonusLabel");
    noStatsLabel = translate("noStatsLabel");
    cardEpisodesTitle = translate("cardEpisodesTitle");
    releaseConditionLabel = translate("releaseConditionLabel");
    costsLabel = translate("costsLabel");
    rewardsLabel = translate("rewardsLabel");
    noEpisodesLabel = translate("noEpisodesLabel");
    episodeStoryReaderLabel = translate("cardEpisodeStoryReaderLink");
    sectionLoadFailedLabel = translate("detailSectionLoadFailed");
    retryLabel = translate("shared.action.retry");
    cardRelatedEventsTitle = translate("cardRelatedEventsTitle");
    cardTabOverviewLabel = translate("cardTab.overview");
    cardTabRelatedLabel = translate("cardTab.related");
    noRelatedEventsLabel = translate("noRelatedEventsLabel");
    noRelatedGachaLabel = translate("noRelatedGachaLabel");
    cardGachaBannersTitle = translate("cardGachaBannersTitle");
    showAllGachaLabel = translate("showAllGachaLabel");
    relatedEventBonusLabel = translate("relatedEventBonusLabel");
    relatedEventStoryLabel = translate("relatedEventStoryLabel");
  };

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
    currentMessages = messages;
    applyTranslations(createI18nTranslator(locale, messages));
  };

  // The page component is reused when navigating to another card: start it on Overview.
  $effect.pre(() => {
    void data.cardId;
    activeDetailTab = "overview";
  });

  const getDetailTabLabel = (tab: CardDetailTab): string =>
    tab === "overview"
      ? cardTabOverviewLabel
      : tab === "stats"
        ? cardStatsTitle
        : tab === "episodes"
          ? cardEpisodesTitle
          : cardTabRelatedLabel;
  const detailTabId = (tab: CardDetailTab): string => `card-detail-tab-${tab}`;
  const detailPanelId = (tab: CardDetailTab): string => `card-detail-panel-${tab}`;
  const handleDetailTabKeydown = (event: KeyboardEvent, index: number): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, detailTabs.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = detailTabs[nextIndex]!;
    activeDetailTab = nextTab;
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
      ? currentTranslate("cardUnavailableInCurrentRegion")
      : currentTranslate("failedToLoadCardData");
  const getCardListHref = (): string =>
    withCardListView(
      resolve("/cards/[region]", { region: data.region }),
      getCardListViewFromSearchParams(page.url.searchParams)
    );
  const getBreadcrumbItems = (currentLabel: string) => [
    {
      label: homeLabel,
      href: resolve("/")
    },
    {
      label: cardListTitle,
      href: getCardListHref()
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
            href: withCardListView(
              resolve("/card/[region]/[id]", { region: regionOption, id: data.cardId }),
              getCardListViewFromSearchParams(page.url.searchParams)
            ),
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
</script>

{#snippet statsCardSkeleton()}
  <!-- Under the Stats tab, so the title stays for assistive technology only. The status sits
       outside the busy card so its announcement is not held back. -->
  <p role="status" class="sr-only">{currentTranslate("detailLoading")}</p>
  <article class="card content-card-shell shadow-sm" aria-busy="true">
    <div class="card-body gap-4 p-3 sm:p-5">
      <h2 class="sr-only">{cardStatsTitle}</h2>

      <div class="space-y-3" aria-hidden="true">
        <div class="content-card-inset rounded-xl p-3 sm:px-4">
          <div class="flex items-center justify-between gap-4">
            <div class="skeleton h-4 w-20 rounded"></div>
            <div class="skeleton h-11 w-20 rounded"></div>
          </div>
          <div class="skeleton mt-3 h-3 rounded-full"></div>
        </div>

        <div class="content-card-inset space-y-3 rounded-xl p-3 sm:px-4">
          <div class="flex items-center justify-between gap-3">
            <div class="skeleton h-4 w-32 rounded"></div>
            <div class="skeleton h-5 w-10 rounded-full"></div>
          </div>
          <div class="space-y-2">
            <div class="skeleton h-4 w-24 rounded"></div>
            <div class="flex gap-2">
              <div class="skeleton h-11 w-12 rounded-lg"></div>
              <div class="skeleton h-11 w-12 rounded-lg"></div>
            </div>
          </div>
          <div>
            <div class="flex items-center justify-between gap-4">
              <div class="skeleton h-4 w-28 rounded"></div>
              <div class="skeleton h-11 w-16 rounded"></div>
            </div>
            <div class="skeleton mt-3 h-3 rounded-full"></div>
          </div>
        </div>

        <div class="space-y-2">
          {#each [0, 1, 2] as panelKey (panelKey)}
            <div class="content-card-inset rounded-xl px-3 sm:px-4 py-2.5">
              <div class="flex items-center justify-between gap-4">
                <div class="skeleton h-4 w-28 rounded"></div>
                <div class="skeleton h-6 w-20 rounded"></div>
              </div>
            </div>
          {/each}
        </div>

        <div class="content-card-inset rounded-xl p-3 sm:px-4">
          <div class="flex items-center justify-between gap-4">
            <div class="skeleton h-4 w-24 rounded"></div>
            <div class="skeleton h-5 w-20 rounded"></div>
          </div>
          <div class="mt-3 space-y-2">
            <div class="skeleton h-3 w-full rounded"></div>
            <div class="skeleton h-3 w-5/6 rounded"></div>
            <div class="skeleton h-3 w-4/6 rounded"></div>
          </div>
        </div>

        <div class="pt-2">
          <div class="content-card-inset rounded-xl px-3 sm:px-4 py-2.5">
            <div class="flex items-center justify-between gap-4">
              <div class="skeleton h-4 w-20 rounded"></div>
              <div class="skeleton h-6 w-24 rounded"></div>
            </div>
            <div class="skeleton mt-2 h-2 rounded-full"></div>
          </div>
        </div>
      </div>
    </div>
  </article>
{/snippet}

{#snippet sectionError(title: string, hideTitle = false)}
  <article class="card content-card-shell shadow-sm">
    <div class="card-body gap-4 p-3 sm:p-5">
      <h2
        class={hideTitle
          ? "sr-only"
          : "text-xs font-semibold uppercase tracking-[0.18em] opacity-60"}
      >
        {title}
      </h2>
      <div class="alert alert-error alert-soft" role="alert">
        <span>{sectionLoadFailedLabel}</span>
        <button
          type="button"
          class="btn btn-outline btn-sm min-h-11"
          onclick={() => void refreshAll()}
        >
          {retryLabel}
        </button>
      </div>
    </div>
  </article>
{/snippet}

<svelte:head>
  {#if data.seo}
    <DiscordEmbedHead seo={data.seo} />
  {:else}
    {#await data.cardPayload}
      <title>{createPageTitle(`${pageTitlePrefix} ${data.cardId}`)}</title>
    {:then payload}
      <title>
        {payload.card
          ? createPageTitle(payload.card.title, currentTranslate("navigation.cards"))
          : createPageTitle(`${pageTitlePrefix} ${data.cardId}`)}
      </title>
      <!-- A failed load is temporary; only a card that does not exist is kept out of indexes. -->
      {#if !payload.card && !payload.error}<meta name="robots" content="noindex" />{/if}
    {:catch}
      <title>{createPageTitle(`${pageTitlePrefix} ${data.cardId}`)}</title>
      <meta name="robots" content="noindex" />
    {/await}
  {/if}
</svelte:head>

<section use:swipeRegion class="content-page-shell gap-4 px-2 pb-6 sm:px-4">
  {#await data.cardPayload}
    <PageHeader
      breadcrumbs={getBreadcrumbItems(`${pageTitlePrefix} ${data.cardId}`)}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}
        <RegionBadgeSwitch options={getCurrentRegionBadgeOption()} />
      {/snippet}
    </PageHeader>

    <DetailPageSkeleton kind="card" />
  {:then payload}
    <PageHeader
      breadcrumbs={getBreadcrumbItems(payload.card?.title ?? `${pageTitlePrefix} ${data.cardId}`)}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}
        {#if dev && payload.debugCardJson}
          <button type="button" class="btn btn-outline btn-sm min-h-11" onclick={openDebugDialog}>
            {debugCardJsonButtonLabel}
          </button>
        {/if}
        {#await data.availableRegions}
          <RegionBadgeSwitch options={getCurrentRegionBadgeOption()} />
        {:then availableRegions}
          <RegionBadgeSwitch options={getRegionBadgeOptions(getRegionOptions(availableRegions))} />
        {:catch}
          <RegionBadgeSwitch options={getCurrentRegionBadgeOption()} />
        {/await}
      {/snippet}
    </PageHeader>

    {#if payload.error}
      <div class="alert alert-error">{currentTranslate(payload.error)}</div>
    {/if}

    {#if payload.card}
      {@const card = payload.card}
      {#snippet infoCard(unitProfiles: Record<string, string>)}
        <CardDetailInfoCard
          {card}
          region={data.region}
          title={cardInfoTitle}
          {internalResourceCodeLabel}
          {supportUnitLabel}
          {gachaPhraseLabel}
          {audioPlayLabel}
          {audioLoadFailedLabel}
          {unitProfiles}
        />
      {/snippet}

      <CardDetailHero
        {card}
        region={data.region}
        uiLocale={displayLocale || data.uiLocale}
        unitProfiles={data.unitProfiles}
        bind:activeTab={activeAssetTab}
        labels={{
          type: typeLabel,
          release: releaseAtLabel,
          frame: cardFrameLabels,
          normal: normalLabel,
          trained: trainedLabel,
          imageUnavailable: imageUnavailableLabel,
          cardImageAltSuffix,
          enlarge: cardArtEnlargeLabel,
          artVersion: cardArtVersionLabel,
          close: closeLabel,
          galleryButton: galleryButtonLabel,
          galleryTitle,
          galleryLoading: galleryLoadingLabel,
          gallery: galleryLabels,
          galleryAssets: {
            thumbnail: galleryThumbnailLabel,
            small: gallerySmallLabel,
            full: galleryFullLabel,
            cutout: galleryCutoutLabel,
            cutoutTrimmed: galleryCutoutTrimmedLabel,
            gacha: galleryGachaLabel
          }
        }}
      />

      <div
        role="tablist"
        aria-label={card.title}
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
            onclick={() => (activeDetailTab = tab)}
            onkeydown={(keyEvent) => handleDetailTabKeydown(keyEvent, index)}
          >
            {getDetailTabLabel(tab)}
          </button>
        {/each}
      </div>

      <!-- Panels stay mounted while hidden, so the stat and skill controls keep their state. -->
      <div
        id={detailPanelId("overview")}
        role="tabpanel"
        aria-labelledby={detailTabId("overview")}
        tabindex="0"
        hidden={activeDetailTab !== "overview"}
        class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start"
      >
        <div class="flex min-w-0 flex-col gap-4">
          <CardDetailSkillCard
            skill={card.skill}
            character={card.character}
            title={cardSkillTitle}
            {skillLevelLabel}
            {durationLabel}
            {effectValueLabel}
            {noSkillLabel}
          />
        </div>

        <div class="flex min-w-0 flex-col gap-4">
          {#await data.unitProfiles then unitProfiles}
            {@render infoCard(unitProfiles)}
          {:catch}
            {@render infoCard({})}
          {/await}
        </div>
      </div>

      <div
        id={detailPanelId("stats")}
        role="tabpanel"
        aria-labelledby={detailTabId("stats")}
        tabindex="0"
        hidden={activeDetailTab !== "stats"}
        class="max-w-3xl"
      >
        {#await Promise.all([data.episodes, data.params])}
          {@render statsCardSkeleton()}
        {:then [episodes, params]}
          <CardDetailStatsCard
            {card}
            {params}
            {episodes}
            title={cardStatsTitle}
            hideTitle
            {levelLabel}
            {performanceLabel}
            {techniqueLabel}
            {staminaLabel}
            {totalLabel}
            {bonusSumLabel}
            {specialTrainingBonusLabel}
            {episodeBonusLabel}
            {masterRankBonusLabel}
            {noStatsLabel}
          />
        {:catch}
          {@render sectionError(cardStatsTitle, true)}
        {/await}
      </div>

      <div
        id={detailPanelId("episodes")}
        role="tabpanel"
        aria-labelledby={detailTabId("episodes")}
        tabindex="0"
        hidden={activeDetailTab !== "episodes"}
        class="max-w-3xl"
      >
        {#await data.episodes then episodes}
          <CardDetailEpisodesCard
            {episodes}
            region={data.region}
            title={cardEpisodesTitle}
            hideTitle
            {releaseConditionLabel}
            {costsLabel}
            {rewardsLabel}
            {noEpisodesLabel}
            storyReaderLabel={episodeStoryReaderLabel}
          />
        {:catch}
          {@render sectionError(cardEpisodesTitle, true)}
        {/await}
      </div>

      <div
        id={detailPanelId("related")}
        role="tabpanel"
        aria-labelledby={detailTabId("related")}
        tabindex="0"
        hidden={activeDetailTab !== "related"}
        class="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:items-start"
      >
        <div class="min-w-0">
          {#await data.relatedEvents then relatedEvents}
            <CardDetailEventsCard
              translate={currentTranslate}
              events={relatedEvents}
              region={data.region}
              uiLocale={displayLocale}
              title={cardRelatedEventsTitle}
              emptyLabel={noRelatedEventsLabel}
              bonusLabel={relatedEventBonusLabel}
              storyLabel={relatedEventStoryLabel}
            />
          {:catch}
            {@render sectionError(cardRelatedEventsTitle)}
          {/await}
        </div>

        <div class="min-w-0">
          {#await data.gachas then gachas}
            <CardDetailGachaCard
              {gachas}
              region={data.region}
              uiLocale={displayLocale}
              title={cardGachaBannersTitle}
              emptyLabel={noRelatedGachaLabel}
              showAllLabel={showAllGachaLabel}
            />
          {:catch}
            {@render sectionError(cardGachaBannersTitle)}
          {/await}
        </div>
      </div>
    {:else if !payload.error}
      {#await data.availableRegions}
        <div class="alert">
          <span class="loading loading-spinner loading-sm"></span>
          {noCardLabel}
        </div>
      {:then availableRegions}
        <div class="alert alert-error">{getUnavailableError(availableRegions)}</div>
      {:catch}
        <div class="alert alert-error">{noCardLabel}</div>
      {/await}
    {/if}

    {#if dev && payload.debugCardJson}
      <EventDebugDialog
        bind:dialog={debugDialog}
        title={debugCardJsonTitle}
        {closeLabel}
        json={payload.debugCardJson}
      />
    {/if}
  {:catch}
    <PageHeader
      breadcrumbs={getBreadcrumbItems(`${pageTitlePrefix} ${data.cardId}`)}
      breadcrumbClass="md:max-w-[68%]"
    />
    <div class="alert alert-error">{currentTranslate("failedToLoadCardData")}</div>
  {/await}
</section>
