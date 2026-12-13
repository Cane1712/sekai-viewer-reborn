<script lang="ts">
  import { browser } from "$app/env";
  import { resolve } from "$app/paths";
  import { swipeRegion } from "#lib/actions/swipe-region.js";
  import GachaDetailBehaviorCard from "#lib/components/gacha/GachaDetailBehaviorCard.svelte";
  import GachaDetailHero from "#lib/components/gacha/GachaDetailHero.svelte";
  import GachaDetailInfoCard from "#lib/components/gacha/GachaDetailInfoCard.svelte";
  import GachaDetailPickupCard from "#lib/components/gacha/GachaDetailPickupCard.svelte";
  import GachaDetailRarityRateCard from "#lib/components/gacha/GachaDetailRarityRateCard.svelte";
  import GachaSimulatorCard from "#lib/components/gacha/GachaSimulatorCard.svelte";
  import Icon from "@iconify/svelte";
  import PageHeader from "#lib/components/shared/PageHeader.svelte";
  import DetailPageSkeleton from "#lib/components/shared/DetailPageSkeleton.svelte";
  import { createCardFrameLabels } from "#lib/components/card/card-presentation.js";
  import { getTablistTargetIndex } from "#lib/a11y/tablist.js";
  import RegionBadgeSwitch, {
    type RegionBadgeOption
  } from "#lib/components/shared/RegionBadgeSwitch.svelte";
  import { createI18nTranslator, resolveStreamingMessages } from "#lib/i18n/runtime.js";
  import type { SupportedRegion } from "#lib/domain/regions.js";
  import type { CountdownUnit } from "#lib/domain/current-event-stage.js";
  import type { GachaStatus } from "#lib/domain/gacha-schedule.js";
  import { createPageTitle } from "#lib/page-title.js";
  import { GalleryDialog } from "@platform/ui-shell";
  import {
    GALLERY_FORMAT_OPTIONS,
    createGalleryLabels,
    getGachaGalleryItems
  } from "#lib/domain/detail-gallery.js";
  import type { PageData } from "./$types";

  let { data }: { data: PageData } = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common", "gacha", "error", "server"]);
  let translationRequestId = 0;
  let currentMessages = $state<Record<string, string>>(getInitialMessages());
  const currentTranslate = $derived(createI18nTranslator(data.uiLocale, currentMessages));

  const getInitialI18nText = (key: string): string =>
    createI18nTranslator(data.uiLocale, getInitialMessages())(key);

  const buildRarityLabelMap = (translate: (key: string) => string): Record<string, string> => ({
    rarity_1: translate("gachaRarity1"),
    rarity_2: translate("gachaRarity2"),
    rarity_3: translate("gachaRarity3"),
    rarity_4: translate("gachaRarity4"),
    rarity_birthday: translate("gachaRarityBirthday"),
    rarity_4_birthday: translate("gachaRarityBirthday")
  });

  type GachaDetailTab = "overview" | "simulator" | "description";

  let displayLocale = $state("");
  let galleryOpen = $state(false);
  let activeDetailTab = $state<GachaDetailTab>("overview");

  let homeLabel = $state(getInitialI18nText("shared.shell.home"));
  let gachaListTitle = $state(getInitialI18nText("navigation.gachas"));
  let pageTitlePrefix = $state(getInitialI18nText("pageTitle.gachaPrefix"));
  let idLabel = $state(getInitialI18nText("idLabel"));
  let nameLabel = $state(getInitialI18nText("nameLabel"));
  let startAtLabel = $state(getInitialI18nText("startAt"));
  let endAtLabel = $state(getInitialI18nText("endAt"));
  let gachaTypeLabel = $state(getInitialI18nText("gachaTypeLabel"));
  let noGachaDataLabel = $state(getInitialI18nText("noGachaData"));
  let galleryButtonLabel = $state(getInitialI18nText("gallery.button"));
  let galleryTitle = $state(getInitialI18nText("gallery.title"));
  let galleryLabels = $state(createGalleryLabels(getInitialI18nText));
  let gachaInfoTitle = $state(getInitialI18nText("gachaInfoTitle"));
  let internalResourceCodeLabel = $state(getInitialI18nText("internalResourceCodeLabel"));
  let currentGachaLabel = $state(getInitialI18nText("currentGachaLabel"));
  let upcomingGachaLabel = $state(getInitialI18nText("gachaStatus.upcoming"));
  let endedGachaLabel = $state(getInitialI18nText("gachaStatus.ended"));
  let gachaPermanentLabel = $state(getInitialI18nText("gachaPermanent"));
  let countdownEndsInLabel = $state(getInitialI18nText("shared.game.countdown.endsIn"));
  let countdownStartsInLabel = $state(getInitialI18nText("shared.game.countdown.startsIn"));
  let gachaTabOverviewLabel = $state(getInitialI18nText("gachaTab.overview"));
  const buildTimeUnitLabels = (
    translate: (key: string) => string
  ): Record<CountdownUnit, string> => ({
    day: translate("shared.time.day"),
    hour: translate("shared.time.hour"),
    minute: translate("shared.time.minute"),
    second: translate("shared.time.second")
  });
  let timeUnitLabels = $state(buildTimeUnitLabels(getInitialI18nText));
  let cardFrameLabels = $state(createCardFrameLabels(getInitialI18nText));
  let logoLabel = $state(getInitialI18nText("gachaAssetTabs.logo"));
  let bannerLabel = $state(getInitialI18nText("assetTab.banner"));
  let backgroundLabel = $state(getInitialI18nText("assetTab.background"));
  let bannerAltSuffix = $state(getInitialI18nText("bannerAltSuffix"));
  let pickupTitle = $state(getInitialI18nText("gachaPickupTitle"));
  let gachaPickupWeight = $state(getInitialI18nText("gachaPickupWeight"));
  let gachaNoPickups = $state(getInitialI18nText("gachaNoPickups"));
  let cardImageAltSuffix = $state(getInitialI18nText("cardImageAltSuffix"));
  let cardAltFallback = $state(getInitialI18nText("cardAltFallback"));
  let simulatorPullFailed = $state(getInitialI18nText("simulatorPullFailed"));
  let gachaProbabilityShowMore = $state(getInitialI18nText("gachaProbabilityShowMore"));
  let gachaSummaryLabel = $state(getInitialI18nText("gachaSummary"));
  let gachaRarityRateTitle = $state(getInitialI18nText("gachaRarityRateTitle"));
  let gachaNoRarityRates = $state(getInitialI18nText("gachaNoRarityRates"));
  let probabilityOpenLabel = $state(getInitialI18nText("gachaProbabilityOpen"));
  let probabilityTitle = $state(getInitialI18nText("gachaProbabilityTitle"));
  let probabilityCloseLabel = $state(getInitialI18nText("gachaProbabilityClose"));
  let probabilityInfoLabel = $state(getInitialI18nText("gachaProbabilityInfoLabel"));
  let probabilityDisclaimer = $state(getInitialI18nText("gachaProbabilityDisclaimer"));
  let probabilityNormalLabel = $state(getInitialI18nText("gachaProbabilityNormal"));
  let probabilityWishLabel = $state(getInitialI18nText("gachaProbabilityWish"));
  let probabilityUnavailableLabel = $state(getInitialI18nText("gachaProbabilityUnavailable"));
  let probabilityLoadingLabel = $state(getInitialI18nText("gachaProbabilityLoading"));
  let probabilityLoadFailedLabel = $state(getInitialI18nText("gachaProbabilityLoadFailed"));
  let probabilityRetryLabel = $state(getInitialI18nText("shared.action.retry"));
  let probabilityConditionalLabel = $state(getInitialI18nText("gachaProbabilityConditional"));
  let probabilityCardIdLabel = $state(getInitialI18nText("gachaProbabilityCardId"));
  let probabilityDiagnosticLabels = $state<Record<string, string>>({});
  let rarityLabels = $state(buildRarityLabelMap(getInitialI18nText));
  let rarityUnknownLabel = $state(getInitialI18nText("gachaRarityUnknown"));
  let rarityRateChoiceNote = $state(getInitialI18nText("gachaRarityRateChoiceNote"));
  let gachaBehaviorTitle = $state(getInitialI18nText("gachaBehaviorTitle"));
  let gachaNoBehaviors = $state(getInitialI18nText("gachaNoBehaviors"));
  let gachaBehaviorSpinCount = $state(getInitialI18nText("gachaBehaviorSpinCount"));
  let gachaBehaviorLimit = $state(getInitialI18nText("gachaBehaviorLimit"));
  let gachaDescriptionLabel = $state(getInitialI18nText("gachaDescription"));
  let gachaDescriptionShowMore = $state(getInitialI18nText("gachaDescriptionShowMore"));
  let gachaDescriptionShowLess = $state(getInitialI18nText("gachaDescriptionShowLess"));

  // Simulator i18n labels
  let simulatorTitle = $state(getInitialI18nText("simulatorTitle"));
  let simulatorPull1 = $state(getInitialI18nText("simulatorPull1"));
  let simulatorPull10 = $state(getInitialI18nText("simulatorPull10"));
  let simulatorReset = $state(getInitialI18nText("simulatorReset"));
  let simulatorTotalPulls = $state(getInitialI18nText("simulatorTotalPulls"));
  let simulatorResults = $state(getInitialI18nText("simulatorResults"));
  let simulatorNoPool = $state(getInitialI18nText("simulatorNoPool"));
  let simulatorEmpty = $state(getInitialI18nText("simulatorEmpty"));
  let simulatorNew = $state(getInitialI18nText("simulatorNew"));
  let simulatorStatsTitle = $state(getInitialI18nText("simulatorStatsTitle"));
  let simulatorRarityStats = $state(getInitialI18nText("shared.game.rarity"));
  let simulatorCountStats = $state(getInitialI18nText("simulatorCountStats"));
  let simulatorRateStats = $state(getInitialI18nText("simulatorRateStats"));
  let simulatorDisclaimer = $state(getInitialI18nText("simulatorDisclaimer"));

  const DESCRIPTION_COLLAPSED_LENGTH = 150;
  let descriptionExpanded = $state(false);

  // The page component is reused when navigating to another gacha: start it on Overview.
  $effect.pre(() => {
    void data.gachaId;
    activeDetailTab = "overview";
    descriptionExpanded = false;
  });

  // The gallery shows one item's images: close it for another item or region.
  $effect.pre(() => {
    void data.region;
    void data.gachaId;
    galleryOpen = false;
  });

  const buildGachaTypeMap = (translate: (key: string) => string): Record<string, string> => ({
    normal: translate("gachaType.normal"),
    ceil: translate("gachaType.ceil"),
    beginner: translate("gachaType.beginner"),
    limited: translate("gachaType.limited"),
    birthday: translate("gachaType.birthday"),
    colorful_festival: translate("gachaType.colorful_festival"),
    gift: translate("gachaType.gift")
  });
  let gachaTypeMap = $state(buildGachaTypeMap(getInitialI18nText));

  const buildLotteryTypeMap = (translate: (key: string) => string): Record<string, string> => ({
    normal: translate("lotteryType.normal"),
    categorized_wish: translate("lotteryType.categorized_wish"),
    rate_choice_first: translate("lotteryType.rate_choice_first"),
    rate_choice_second: translate("lotteryType.rate_choice_second"),
    rate_choice: translate("lotteryType.rate_choice"),
    unknown: translate("lotteryType.unknown")
  });
  let lotteryTypeMap = $state(buildLotteryTypeMap(getInitialI18nText));

  const buildBehaviorTypeMap = (translate: (key: string) => string): Record<string, string> => ({
    normal: translate("behaviorType.normal"),
    once_a_day: translate("behaviorType.once_a_day"),
    once_a_week: translate("behaviorType.once_a_week"),
    over_rarity_3_once: translate("behaviorType.over_rarity_3_once"),
    over_rarity_4_once: translate("behaviorType.over_rarity_4_once")
  });
  let behaviorTypeMap = $state(buildBehaviorTypeMap(getInitialI18nText));

  const buildSpinnableTypeMap = (translate: (key: string) => string): Record<string, string> => ({
    any: translate("spinnableType.any"),
    colorful_pass: translate("spinnableType.colorful_pass")
  });
  let spinnableTypeMap = $state(buildSpinnableTypeMap(getInitialI18nText));

  const buildResourceCategoryMap = (
    translate: (key: string) => string
  ): Record<string, string> => ({
    consume_resource: translate("resourceCategory.consume_resource"),
    free_resource: translate("resourceCategory.free_resource")
  });
  let resourceCategoryMap = $state(buildResourceCategoryMap(getInitialI18nText));

  const buildCostResourceTypeMap = (
    translate: (key: string) => string
  ): Record<string, string> => ({
    jewel: translate("costResourceType.jewel"),
    paid_jewel: translate("costResourceType.paid_jewel"),
    gacha_ticket: translate("costResourceType.gacha_ticket")
  });
  let costResourceTypeMap = $state(buildCostResourceTypeMap(getInitialI18nText));

  const applyTranslations = (translate: (key: string) => string): void => {
    homeLabel = translate("shared.shell.home");
    gachaListTitle = translate("navigation.gachas");
    pageTitlePrefix = translate("pageTitle.gachaPrefix");
    idLabel = translate("idLabel");
    nameLabel = translate("nameLabel");
    startAtLabel = translate("startAt");
    endAtLabel = translate("endAt");
    gachaTypeLabel = translate("gachaTypeLabel");
    noGachaDataLabel = translate("noGachaData");
    galleryButtonLabel = translate("gallery.button");
    galleryTitle = translate("gallery.title");
    galleryLabels = createGalleryLabels(translate);
    gachaInfoTitle = translate("gachaInfoTitle");
    internalResourceCodeLabel = translate("internalResourceCodeLabel");
    currentGachaLabel = translate("currentGachaLabel");
    upcomingGachaLabel = translate("gachaStatus.upcoming");
    endedGachaLabel = translate("gachaStatus.ended");
    gachaPermanentLabel = translate("gachaPermanent");
    countdownEndsInLabel = translate("shared.game.countdown.endsIn");
    countdownStartsInLabel = translate("shared.game.countdown.startsIn");
    gachaTabOverviewLabel = translate("gachaTab.overview");
    timeUnitLabels = buildTimeUnitLabels(translate);
    cardFrameLabels = createCardFrameLabels(translate);
    logoLabel = translate("gachaAssetTabs.logo");
    bannerLabel = translate("assetTab.banner");
    backgroundLabel = translate("assetTab.background");
    bannerAltSuffix = translate("bannerAltSuffix");
    pickupTitle = translate("gachaPickupTitle");
    gachaPickupWeight = translate("gachaPickupWeight");
    gachaNoPickups = translate("gachaNoPickups");
    cardImageAltSuffix = translate("cardImageAltSuffix");
    cardAltFallback = translate("cardAltFallback");
    simulatorPullFailed = translate("simulatorPullFailed");
    gachaProbabilityShowMore = translate("gachaProbabilityShowMore");
    gachaSummaryLabel = translate("gachaSummary");
    gachaRarityRateTitle = translate("gachaRarityRateTitle");
    gachaNoRarityRates = translate("gachaNoRarityRates");
    probabilityOpenLabel = translate("gachaProbabilityOpen");
    probabilityTitle = translate("gachaProbabilityTitle");
    probabilityCloseLabel = translate("gachaProbabilityClose");
    probabilityInfoLabel = translate("gachaProbabilityInfoLabel");
    probabilityDisclaimer = translate("gachaProbabilityDisclaimer");
    probabilityNormalLabel = translate("gachaProbabilityNormal");
    probabilityWishLabel = translate("gachaProbabilityWish");
    probabilityUnavailableLabel = translate("gachaProbabilityUnavailable");
    probabilityLoadingLabel = translate("gachaProbabilityLoading");
    probabilityLoadFailedLabel = translate("gachaProbabilityLoadFailed");
    probabilityRetryLabel = translate("shared.action.retry");
    probabilityConditionalLabel = translate("gachaProbabilityConditional");
    probabilityCardIdLabel = translate("gachaProbabilityCardId");
    probabilityDiagnosticLabels = Object.fromEntries(
      [
        "missing-card-id",
        "missing-card-rarity",
        "unsupported-lottery-type",
        "unmatched-card-semantics",
        "invalid-weight",
        "invalid-rate",
        "rate-conflict",
        "empty-pool",
        "incomplete-metadata",
        "invalid-rate-choice"
      ].map((key) => [key, translate(`gachaProbabilityDiagnostic.${key}`)])
    );
    rarityLabels = buildRarityLabelMap(translate);
    rarityUnknownLabel = translate("gachaRarityUnknown");
    rarityRateChoiceNote = translate("gachaRarityRateChoiceNote");
    gachaBehaviorTitle = translate("gachaBehaviorTitle");
    gachaNoBehaviors = translate("gachaNoBehaviors");
    gachaBehaviorSpinCount = translate("gachaBehaviorSpinCount");
    gachaBehaviorLimit = translate("gachaBehaviorLimit");
    gachaDescriptionLabel = translate("gachaDescription");
    gachaDescriptionShowMore = translate("gachaDescriptionShowMore");
    gachaDescriptionShowLess = translate("gachaDescriptionShowLess");
    simulatorTitle = translate("simulatorTitle");
    simulatorPull1 = translate("simulatorPull1");
    simulatorPull10 = translate("simulatorPull10");
    simulatorReset = translate("simulatorReset");
    simulatorTotalPulls = translate("simulatorTotalPulls");
    simulatorResults = translate("simulatorResults");
    simulatorNoPool = translate("simulatorNoPool");
    simulatorEmpty = translate("simulatorEmpty");
    simulatorNew = translate("simulatorNew");
    simulatorStatsTitle = translate("simulatorStatsTitle");
    simulatorRarityStats = translate("shared.game.rarity");
    simulatorCountStats = translate("simulatorCountStats");
    simulatorRateStats = translate("simulatorRateStats");
    simulatorDisclaimer = translate("simulatorDisclaimer");
    gachaTypeMap = buildGachaTypeMap(translate);
    lotteryTypeMap = buildLotteryTypeMap(translate);
    behaviorTypeMap = buildBehaviorTypeMap(translate);
    spinnableTypeMap = buildSpinnableTypeMap(translate);
    resourceCategoryMap = buildResourceCategoryMap(translate);
    costResourceTypeMap = buildCostResourceTypeMap(translate);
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
    applyTranslations(createI18nTranslator(locale, messages));
    currentMessages = messages;
  };

  const regionDisplayOrder: SupportedRegion[] = ["jp", "en", "tw", "kr", "cn"];
  const getRegionOptions = (availableRegions: SupportedRegion[]): SupportedRegion[] =>
    regionDisplayOrder.filter(
      (regionOption) => availableRegions.includes(regionOption) || regionOption === data.region
    );
  const hasAlternativeRegion = (availableRegions: SupportedRegion[]): boolean =>
    availableRegions.some((regionOption) => regionOption !== data.region);
  const getGachaListHref = (): string => resolve("/gachas/[region]", { region: data.region });
  const getBreadcrumbItems = (currentLabel: string) => [
    { label: homeLabel, href: resolve("/") },
    { label: gachaListTitle, href: getGachaListHref() },
    { label: currentLabel }
  ];
  const getRegionBadgeOptions = (regionOptions: SupportedRegion[]): RegionBadgeOption[] =>
    regionOptions.map((regionOption) =>
      regionOption === data.region
        ? { key: regionOption, label: regionOption.toUpperCase(), active: true }
        : {
            key: regionOption,
            label: regionOption.toUpperCase(),
            href: resolve("/gacha/[region]/[id]", { region: regionOption, id: data.gachaId }),
            active: false
          }
    );
  const getCurrentRegionBadgeOption = (): RegionBadgeOption[] => [
    { key: data.region, label: data.region.toUpperCase(), active: true }
  ];

  const getStatusLabels = (): Record<GachaStatus, string> => ({
    current: currentGachaLabel,
    upcoming: upcomingGachaLabel,
    ended: endedGachaLabel
  });

  // Sections follow the approved layout; the description tab exists only when there is text.
  const getDetailTabs = (hasDescription: boolean): GachaDetailTab[] =>
    hasDescription ? ["overview", "simulator", "description"] : ["overview", "simulator"];
  const getDetailTabLabel = (tab: GachaDetailTab): string =>
    tab === "overview"
      ? gachaTabOverviewLabel
      : tab === "simulator"
        ? simulatorTitle
        : gachaDescriptionLabel;
  const detailTabId = (tab: GachaDetailTab): string => `gacha-detail-tab-${tab}`;
  const detailPanelId = (tab: GachaDetailTab): string => `gacha-detail-panel-${tab}`;
  const handleDetailTabKeydown = (
    event: KeyboardEvent,
    index: number,
    tabs: GachaDetailTab[]
  ): void => {
    const nextIndex = getTablistTargetIndex(event.key, index, tabs.length);
    if (nextIndex === null) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex]!;
    activeDetailTab = nextTab;
    document.getElementById(detailTabId(nextTab))?.focus();
  };
</script>

<svelte:head>
  {#await data.gachaPayload}
    <title>{createPageTitle(`${pageTitlePrefix} ${data.gachaId}`)}</title>
  {:then payload}
    <title>
      {payload.gacha?.name
        ? createPageTitle(payload.gacha.name, gachaListTitle)
        : createPageTitle(`${pageTitlePrefix} ${data.gachaId}`)}
    </title>
    {#if !payload.gacha}<meta name="robots" content="noindex" />{/if}
  {/await}
</svelte:head>

<section use:swipeRegion class="content-page-shell gap-4 px-2">
  {#await data.gachaPayload}
    <PageHeader
      breadcrumbs={getBreadcrumbItems(`${pageTitlePrefix} ${data.gachaId}`)}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}
        <RegionBadgeSwitch options={getCurrentRegionBadgeOption()} />
      {/snippet}
    </PageHeader>

    <DetailPageSkeleton kind="gacha" />
  {:then payload}
    <PageHeader
      breadcrumbs={getBreadcrumbItems(payload.gacha?.name ?? `${pageTitlePrefix} ${data.gachaId}`)}
      breadcrumbClass="md:max-w-[68%]"
    >
      {#snippet actions()}
        {#await data.availableRegions then availableRegions}
          <RegionBadgeSwitch options={getRegionBadgeOptions(getRegionOptions(availableRegions))} />
        {/await}
      {/snippet}
    </PageHeader>

    {#if payload.error}
      <div class="alert alert-error">{payload.error}</div>
    {/if}

    {#if payload.gacha}
      {@const gacha = payload.gacha}
      {@const description = gacha.gachaInformation?.description ?? ""}
      {@const detailTabs = getDetailTabs(description.length > 0)}
      {@const currentDetailTab = detailTabs.includes(activeDetailTab)
        ? activeDetailTab
        : "overview"}
      {@const galleryItems = getGachaGalleryItems(gacha, data.gachaId, data.region, {
        logo: logoLabel,
        banner: bannerLabel,
        background: backgroundLabel,
        bannerAltSuffix,
        fallbackTitle: `${pageTitlePrefix} ${data.gachaId}`
      })}
      <GachaDetailHero
        {gacha}
        gachaId={data.gachaId}
        region={data.region}
        uiLocale={displayLocale || data.uiLocale}
        labels={{
          fallbackTitle: `${pageTitlePrefix} ${data.gachaId}`,
          status: getStatusLabels(),
          permanent: gachaPermanentLabel,
          endsIn: countdownEndsInLabel,
          startsIn: countdownStartsInLabel,
          timeUnits: timeUnitLabels
        }}
        gallery={galleryItems.length > 0
          ? { label: galleryButtonLabel, onclick: () => (galleryOpen = true) }
          : null}
      />

      {#if galleryItems.length > 0}
        <GalleryDialog
          bind:open={galleryOpen}
          title={gacha.name ?? `${pageTitlePrefix} ${data.gachaId}`}
          eyebrow={galleryTitle}
          items={galleryItems}
          formatOptions={GALLERY_FORMAT_OPTIONS}
          labels={galleryLabels}
        />
      {/if}

      <div
        role="tablist"
        aria-label={gacha.name ?? `${pageTitlePrefix} ${data.gachaId}`}
        class="tabs tabs-border flex-nowrap overflow-x-auto border-b border-(--archive-border-subtle)"
        data-swipe-region-skip
      >
        {#each detailTabs as tab, index (tab)}
          <button
            id={detailTabId(tab)}
            type="button"
            role="tab"
            aria-selected={currentDetailTab === tab}
            aria-controls={detailPanelId(tab)}
            tabindex={currentDetailTab === tab ? 0 : -1}
            class={`tab min-h-11 shrink-0 px-4 font-semibold ${currentDetailTab === tab ? "tab-active text-(--archive-text-strong)" : "text-(--archive-text-muted)"}`}
            onclick={() => (activeDetailTab = tab)}
            onkeydown={(event) => handleDetailTabKeydown(event, index, detailTabs)}
          >
            {getDetailTabLabel(tab)}
          </button>
        {/each}
      </div>

      <!-- Panels stay mounted while hidden, so simulator pulls survive a tab switch.
           From lg the costs join the pick-up column (summary last) and the narrower column keeps
           the rarity rates and the info card. Below lg the columns dissolve (`contents`) and
           `order` keeps today's single-column order: pick-up, summary, rates, costs, info. -->
      <div
        id={detailPanelId("overview")}
        role="tabpanel"
        aria-labelledby={detailTabId("overview")}
        hidden={currentDetailTab !== "overview"}
        class="flex flex-col gap-4 lg:grid lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start"
        data-testid="gacha-overview"
      >
        <div
          class="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4"
          data-testid="gacha-overview-main"
        >
          <div class="order-1 min-w-0 lg:order-0" data-testid="gacha-overview-pickup">
            <GachaDetailPickupCard
              pickupCards={payload.pickupCards}
              region={data.region}
              title={pickupTitle}
              weightLabel={gachaPickupWeight}
              noPickupsLabel={gachaNoPickups}
              cardAltSuffix={cardImageAltSuffix}
              cardAltFallbackLabel={cardAltFallback}
              {cardFrameLabels}
            />
          </div>
          {#if gacha.gachaBehaviors}
            <div class="order-4 min-w-0 lg:order-0" data-testid="gacha-overview-costs">
              <GachaDetailBehaviorCard
                behaviors={gacha.gachaBehaviors}
                title={gachaBehaviorTitle}
                noBehaviorsLabel={gachaNoBehaviors}
                spinCountLabel={gachaBehaviorSpinCount}
                limitLabel={gachaBehaviorLimit}
                region={data.region}
                {behaviorTypeMap}
                {spinnableTypeMap}
                {resourceCategoryMap}
                {costResourceTypeMap}
              />
            </div>
          {/if}
          {#if gacha.summary}
            <article
              class="card order-2 content-card-shell shadow-sm lg:order-0"
              data-testid="gacha-overview-summary"
            >
              <div class="card-body gap-3 p-3 sm:p-5">
                <p
                  class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"
                >
                  <Icon
                    icon="mdi:text-short"
                    class="size-4 shrink-0 translate-y-[0.5px]"
                    aria-hidden="true"
                  />
                  <span>{gachaSummaryLabel}</span>
                </p>
                <div class="content-card-inset rounded-xl p-3 sm:px-4">
                  <p class="text-sm/7 opacity-90">{gacha.summary}</p>
                </div>
              </div>
            </article>
          {/if}
        </div>

        <div
          class="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4"
          data-testid="gacha-overview-side"
        >
          {#if gacha.gachaCardRarityRates}
            <div class="order-3 min-w-0 lg:order-0" data-testid="gacha-overview-rates">
              <GachaDetailRarityRateCard
                rates={gacha.gachaCardRarityRates}
                title={gachaRarityRateTitle}
                noRatesLabel={gachaNoRarityRates}
                {lotteryTypeMap}
                {rarityUnknownLabel}
                rateChoiceExplanation={rarityRateChoiceNote}
                region={data.region}
                gachaId={data.gachaId}
                {probabilityOpenLabel}
                {probabilityTitle}
                {probabilityCloseLabel}
                {probabilityInfoLabel}
                {probabilityDisclaimer}
                {probabilityNormalLabel}
                {probabilityWishLabel}
                {probabilityUnavailableLabel}
                {probabilityLoadingLabel}
                {probabilityLoadFailedLabel}
                {probabilityRetryLabel}
                {probabilityConditionalLabel}
                cardIdLabel={probabilityCardIdLabel}
                diagnosticLabels={probabilityDiagnosticLabels}
                {rarityLabels}
                cardAltSuffix={cardImageAltSuffix}
                probabilityShowMoreLabel={gachaProbabilityShowMore}
              />
            </div>
          {/if}
          <div class="order-5 min-w-0 lg:order-0" data-testid="gacha-overview-info">
            <GachaDetailInfoCard
              {gacha}
              uiLocale={displayLocale || data.uiLocale}
              title={gachaInfoTitle}
              {idLabel}
              {internalResourceCodeLabel}
              {nameLabel}
              {gachaTypeLabel}
              {gachaTypeMap}
              {startAtLabel}
              {endAtLabel}
              {noGachaDataLabel}
            />
          </div>
        </div>
      </div>

      <div
        id={detailPanelId("simulator")}
        role="tabpanel"
        aria-labelledby={detailTabId("simulator")}
        hidden={currentDetailTab !== "simulator"}
      >
        <GachaSimulatorCard
          gachaId={data.gachaId}
          region={data.region}
          behaviors={gacha.gachaBehaviors}
          {behaviorTypeMap}
          {spinnableTypeMap}
          title={simulatorTitle}
          pull1Label={simulatorPull1}
          pull10Label={simulatorPull10}
          resetLabel={simulatorReset}
          totalPullsLabel={simulatorTotalPulls}
          resultsLabel={simulatorResults}
          noPoolLabel={simulatorNoPool}
          emptyLabel={simulatorEmpty}
          newLabel={simulatorNew}
          statsTitle={simulatorStatsTitle}
          rarityStatsLabel={simulatorRarityStats}
          countStatsLabel={simulatorCountStats}
          rateStatsLabel={simulatorRateStats}
          disclaimerLabel={simulatorDisclaimer}
          pullFailedLabel={simulatorPullFailed}
          cardAltSuffix={cardImageAltSuffix}
          cardAltFallbackLabel={cardAltFallback}
        />
      </div>

      {#if description}
        {@const needsTruncation = description.length > DESCRIPTION_COLLAPSED_LENGTH}
        {@const displayDesc =
          !needsTruncation || descriptionExpanded
            ? description
            : description.slice(0, DESCRIPTION_COLLAPSED_LENGTH) + "…"}
        <div
          id={detailPanelId("description")}
          role="tabpanel"
          aria-labelledby={detailTabId("description")}
          hidden={currentDetailTab !== "description"}
          class="max-w-3xl"
        >
          <article class="card content-card-shell shadow-sm">
            <div class="card-body gap-3 p-3 sm:p-5">
              <p
                class="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.18em] opacity-60"
              >
                <Icon
                  icon="mdi:text-box-outline"
                  class="size-4 shrink-0 translate-y-[0.5px]"
                  aria-hidden="true"
                />
                <span>{gachaDescriptionLabel}</span>
              </p>
              <div class="content-card-inset rounded-xl p-3 sm:px-4">
                <p class="text-sm/7 whitespace-pre-line opacity-90">{displayDesc}</p>
                {#if needsTruncation}
                  <button
                    type="button"
                    aria-expanded={descriptionExpanded}
                    onclick={() => (descriptionExpanded = !descriptionExpanded)}
                    class="btn btn-ghost btn-sm mt-1.5 min-h-11 gap-1 px-2 text-xs"
                  >
                    <Icon
                      icon={descriptionExpanded ? "mdi:chevron-up" : "mdi:chevron-down"}
                      class="size-3.5"
                      aria-hidden="true"
                    />
                    {descriptionExpanded ? gachaDescriptionShowLess : gachaDescriptionShowMore}
                  </button>
                {/if}
              </div>
            </div>
          </article>
        </div>
      {/if}
    {:else if !payload.error}
      {#await data.availableRegions}
        <div class="alert">
          <span class="loading loading-spinner loading-sm"></span>{noGachaDataLabel}
        </div>
      {:then availableRegions}
        {#if hasAlternativeRegion(availableRegions)}
          <div class="alert alert-warning">
            <span>{currentTranslate("gachaUnavailableInCurrentRegion")}</span>
          </div>
        {:else}
          <div class="alert alert-warning">
            <span>{currentTranslate("failedToLoadGachaData")}</span>
          </div>
        {/if}
      {/await}
    {/if}
  {/await}
</section>
