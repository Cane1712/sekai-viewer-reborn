<script lang="ts">
  import "../app.css";
  import "#lib/icons/mdi.js";
  import { version as clientVersion } from "$app/env";
  import { asset, resolve } from "$app/paths";
  import { beforeNavigate, goto, refreshAll } from "$app/navigation";
  import { navigating, page, updated } from "$app/state";
  import Icon from "@iconify/svelte";
  import {
    setContentDisplaySettings,
    type ContentDisplaySettingsState
  } from "#lib/settings/content-display.js";

  import {
    filterUiLocales,
    getUiLocaleDirection,
    getUiLocaleDisplayNames,
    suggestUiLocales,
    supportedUiLocales,
    uiLocaleNameByCode,
    type SupportedUiLocale
  } from "#lib/i18n/config.js";
  import { regionLabels, supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
  import { getCardListViewFromSearchParams, withCardListView } from "#lib/card-list-view.js";
  import MobileQuickNavigation from "#lib/components/MobileQuickNavigation.svelte";
  import OnboardingDialog from "#lib/components/OnboardingDialog.svelte";
  import SiteUpdateNotice from "#lib/components/SiteUpdateNotice.svelte";
  import {
    GlobalNotificationBanner,
    LanguagePicker,
    LanguagePickerDialog,
    trackPageLeave,
    ViewerShell
  } from "@platform/ui-shell";
  import { onMount, tick, type Snippet } from "svelte";
  import {
    createI18nTranslator,
    resolveStreamingMessages,
    requestI18nLocale,
    isLocaleLoading,
    setI18nLocale
  } from "#lib/i18n/runtime.js";
  import {
    DEFAULT_REGION,
    DEFAULT_UI_LOCALE,
    normalizeRegion,
    normalizeUiLocale,
    PREFERRED_REGION_CHANGE_EVENT,
    PREFERRED_REGION_STORAGE_KEY,
    persistPreferredRegion,
    resolvePreferredRegion,
    SIDEBAR_COLLAPSED_COOKIE_NAME,
    UI_LOCALE_COOKIE_NAME
  } from "#lib/i18n/region.js";

  import {
    setTitlePreviewLabels,
    type TitlePreviewLabels
  } from "#lib/components/shared/title-preview-labels.js";

  import {
    readOnboardingSeen,
    readSeenSiteVersion,
    writeOnboardingSeen,
    writeSeenSiteVersion
  } from "#lib/onboarding.js";
  import { getSiteUpdateForVersion, resolveSiteVersion } from "#lib/site-updates.js";
  import { setHomeSiteUpdateNotice } from "#lib/home-site-update-notice.js";
  import { DeploymentUpdateMonitor } from "#lib/deployment-update.svelte.js";
  import { getChibiHref, getLive2dHref, getStoryReaderHref } from "#lib/media-lab-site.js";
  import { getEventTrackerSiteHref, getMusicRecommenderHref } from "#lib/tools-site.js";
  import type { LayoutData } from "./$types";

  type ThemeMode = "light" | "dark" | "auto";
  type ThemeName = "default" | "sakura" | "mint";
  type ResolvedTheme = "light" | "dark";
  type SidebarGroupId =
    "library" | "activities" | "progression" | "mysekai" | "project" | "moreSites";
  type ContentSiteSidebarItem =
    | {
        type?: "link";
        label: string;
        href?: string;
        active?: boolean;
        icon?: string;
        disabled?: boolean;
        external?: boolean;
        groupId?: SidebarGroupId;
      }
    | {
        type: "section";
        label: string;
        groupId: SidebarGroupId;
      };

  const THEME_STORAGE_KEY = "content_site_theme_mode";
  const THEME_NAME_STORAGE_KEY = "content_site_theme_name";
  const CONTENT_DISPLAY_STORAGE_KEY = "content_site_content_display_settings";
  const DESKTOP_SETTINGS_MENU_ID = "content-site-desktop-settings-menu";
  const DESKTOP_THEME_MENU_ID = "content-site-desktop-theme-menu";
  const LOCALE_MENU_ID = "content-site-locale-menu";
  const MOBILE_SETTINGS_MENU_ID = "content-site-mobile-settings-menu";
  const CONTENT_SITE_DRAWER_ID = "content-site-drawer";
  const languagePickerOptions = supportedUiLocales.map((code) => ({
    code,
    name: uiLocaleNameByCode[code]
  }));
  const themeNameOptions: ThemeName[] = ["default", "sakura", "mint"];
  let { data, children }: { data: LayoutData; children: Snippet } = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common"]);
  let currentLayoutMessages = $state<Record<string, string>>(getInitialMessages());
  const getInitialI18nText = (key: string): string =>
    createI18nTranslator(data.uiLocale, getInitialMessages())(key);
  let uiLocale = $derived<SupportedUiLocale>(normalizeUiLocale(data.uiLocale, DEFAULT_UI_LOCALE));
  const layoutTranslate = $derived(createI18nTranslator(uiLocale, currentLayoutMessages));
  let themeName = $state<ThemeName>("default");
  let themeMode = $state<ThemeMode>("auto");
  const getInitialPreferredRegion = (): SupportedRegion => data.preferredRegion;
  let preferredRegion = $state<SupportedRegion>(getInitialPreferredRegion());
  let resolvedTheme = $state<ResolvedTheme>("light");
  let isDesktopSettingsMenuOpen = $state(false);
  let isDesktopThemeMenuOpen = $state(false);
  let isMobileSettingsMenuOpen = $state(false);
  let isLocaleMenuOpen = $state(false);
  let isLanguageDialogOpen = $state(false);
  // True from opening the language dialog until its native `close` event, which
  // arrives only after the click that chose a language has finished propagating.
  let isLanguageDialogModal = false;
  let systemThemeMediaQuery: MediaQueryList | null = null;
  let mobileSettingsMenu: HTMLDivElement | null = null;
  let desktopSettingsMenu: HTMLDivElement | null = null;
  let desktopThemeMenu: HTMLDivElement | null = null;
  let localeMenu: HTMLDivElement | null = null;
  let mobileSettingsButton: HTMLButtonElement | null = null;
  let desktopSettingsButton: HTMLButtonElement | null = null;
  let desktopThemeButton: HTMLButtonElement | null = null;
  let localeButton: HTMLButtonElement | null = null;
  let languageRowButton: HTMLButtonElement | null = $state(null);
  let localeLoadingProgress = $state(0);
  let localeLoadingInterval: ReturnType<typeof setInterval> | null = null;
  let localeProgressResetTimeout: ReturnType<typeof setTimeout> | null = null;
  let translationRequestId = 0;
  let homeLabel = $state(getInitialI18nText("home"));
  let openSidebarLabel = $state(getInitialI18nText("aria.openSidebar"));
  let closeSidebarLabel = $state(getInitialI18nText("aria.closeSidebar"));
  let collapseSidebarLabel = $state(getInitialI18nText("aria.collapseSidebar"));
  let expandSidebarLabel = $state(getInitialI18nText("aria.expandSidebar"));
  let skipToMainLabel = $state(getInitialI18nText("aria.skipToMainContent"));
  let navigationLoadingLabel = $state(getInitialI18nText("aria.loadingPage"));
  const pageLeave = trackPageLeave(beforeNavigate);
  let sidebarLabel = $state(getInitialI18nText("navigation.sidebarTitle"));
  let libraryLabel = $state(getInitialI18nText("navigation.library"));
  let activitiesLabel = $state(getInitialI18nText("navigation.activities"));
  let progressionLabel = $state(getInitialI18nText("navigation.progression"));
  let projectLabel = $state(getInitialI18nText("navigation.project"));
  let moreSitesLabel = $state(getInitialI18nText("navigation.moreSites"));
  let storyReaderLabel = $state(getInitialI18nText("navigation.storyReader"));
  let live2dLabel = $state(getInitialI18nText("navigation.live2d"));
  let chibiLabel = $state(getInitialI18nText("navigation.chibi"));
  let eventTrackerLabel = $state(getInitialI18nText("eventTrackerLink"));
  let musicRecommenderLabel = $state(getInitialI18nText("navigation.musicRecommender"));
  let gameNewsLabel = $state(getInitialI18nText("navigation.gameNews"));
  let charactersLabel = $state(getInitialI18nText("navigation.characters"));
  let cardsLabel = $state(getInitialI18nText("navigation.cards"));
  let songsLabel = $state(getInitialI18nText("navigation.songs"));
  let eventsLabel = $state(getInitialI18nText("navigation.events"));
  let gachasLabel = $state(getInitialI18nText("navigation.gachas"));
  let virtualLivesLabel = $state(getInitialI18nText("navigation.virtualLives"));
  let missionsLabel = $state(getInitialI18nText("navigation.missions"));
  let honorsLabel = $state(getInitialI18nText("navigation.honors"));
  let stampsLabel = $state(getInitialI18nText("navigation.stamps"));
  let comicsLabel = $state(getInitialI18nText("navigation.comics"));
  let costumesLabel = $state(getInitialI18nText("navigation.costumes"));
  let mysekaiLabel = $state(getInitialI18nText("navigation.mysekai"));
  let mysekaiFixturesLabel = $state(getInitialI18nText("navigation.mysekaiFixtures"));
  let mysekaiMaterialsLabel = $state(getInitialI18nText("navigation.mysekaiMaterials"));
  let mysekaiSoundtracksLabel = $state(getInitialI18nText("navigation.mysekaiSoundtracks"));
  let mysekaiShopLabel = $state(getInitialI18nText("navigation.mysekaiShop"));
  let mysekaiPhotoFramesLabel = $state(getInitialI18nText("navigation.mysekaiPhotoFrames"));
  // Any reward list can open a title preview, so the layout provides its labels.
  const titlePreviewLabelsFrom = (text: (key: string) => string): TitlePreviewLabels => ({
    dialog: text("titlePreview.dialog"),
    close: text("closeLabel"),
    loading: text("detailLoading"),
    error: text("titlePreview.error"),
    retry: text("listRetry"),
    rarity: text("rarityLabel"),
    levels: text("titlePreview.levels"),
    level: text("levelLabel"),
    condition: text("titlePreview.condition"),
    imageUnavailable: text("imageUnavailable"),
    rarities: {
      low: text("titlePreview.rarity.low"),
      middle: text("titlePreview.rarity.middle"),
      high: text("titlePreview.rarity.high"),
      highest: text("titlePreview.rarity.highest")
    }
  });
  let titlePreviewLabels = $state(titlePreviewLabelsFrom(getInitialI18nText));
  setTitlePreviewLabels(() => titlePreviewLabels);
  let supportLabel = $state(getInitialI18nText("navigation.support"));
  let quickNavigationLabel = $state(getInitialI18nText("navigation.quickNavigation"));
  let settingsLabel = $state(getInitialI18nText("settings.title"));
  let themeControlLabel = $state(getInitialI18nText("settings.appearance"));
  let themePaletteLabel = $state(getInitialI18nText("settings.theme"));
  let gameContentRegionLabel = $state(getInitialI18nText("settings.gameContentRegion"));
  let interfaceLanguageLabel = $state(getInitialI18nText("settings.interfaceLanguage"));
  let searchLanguagesLabel = $state(getInitialI18nText("settings.searchLanguages"));
  let searchLanguagesPlaceholder = $state(
    getInitialI18nText("settings.searchLanguagesPlaceholder")
  );
  let suggestedLanguagesLabel = $state(getInitialI18nText("settings.suggestedLanguages"));
  let allLanguagesLabel = $state(getInitialI18nText("settings.allLanguages"));
  let noMatchingLanguageLabel = $state(getInitialI18nText("settings.noMatchingLanguage"));
  let dialogCloseLabel = $state(getInitialI18nText("closeLabel"));
  let contentDisplayLabel = $state(getInitialI18nText("settings.contentDisplay"));
  let showSpoilerContentLabel = $state(getInitialI18nText("settings.showSpoilerContent"));
  let mosaickedSpoilerContentLabel = $state(getInitialI18nText("settings.mosaickedSpoilerContent"));
  let lowMotionModeLabel = $state(getInitialI18nText("settings.lowMotionMode"));
  let ongoingFirstLabel = $state(getInitialI18nText("settings.ongoingFirst"));
  let backToTopLabel = $state(getInitialI18nText("backToTopLabel"));
  let loadingLanguagePackLabel = $state(getInitialI18nText("loadingLanguagePack"));
  let switchThemeAriaLabel = $state(getInitialI18nText("aria.switchTheme"));
  let switchUiLanguageCurrentLabel = $state(getInitialI18nText("aria.switchUiLanguageCurrent"));
  let themeNameLabels = $state<Record<ThemeName, string>>({
    default: getInitialI18nText("themeName.default"),
    sakura: getInitialI18nText("themeName.sakura"),
    mint: getInitialI18nText("themeName.mint")
  });
  let showBackToTop = $state(false);
  let hasSeenOnboarding = $state(false);
  let isOnboardingDialogOpen = $state(false);
  let onboardingMosaicStepEnabled = $state(false);
  let seenSiteVersion = $state<string | null>(null);
  let backToTopAnimationFrame = 0;
  let contentDisplaySettings = $state<ContentDisplaySettingsState>({
    showSpoilerContent: false,
    mosaickedSpoilerContent: true,
    lowMotionMode: false,
    ongoingFirst: true
  });

  setContentDisplaySettings(contentDisplaySettings);

  const sidebarRegion = $derived.by<SupportedRegion>(() => {
    const [first, second] = page.url.pathname.split("/").filter(Boolean);

    if (
      (first === "character" ||
        first === "characters" ||
        first === "unit" ||
        first === "card" ||
        first === "cards") &&
      second
    ) {
      return normalizeRegion(second, preferredRegion);
    }

    if (
      (first === "event" ||
        first === "events" ||
        first === "gacha" ||
        first === "gachas" ||
        first === "music" ||
        first === "musics" ||
        first === "missions" ||
        first === "honors" ||
        first === "stamps" ||
        first === "comics" ||
        first === "costumes" ||
        first === "costume" ||
        first === "virtual-live" ||
        first === "virtual-lives") &&
      second
    ) {
      return normalizeRegion(second, preferredRegion);
    }

    if (first === "news" && second) {
      return normalizeRegion(second, preferredRegion);
    }

    return preferredRegion;
  });

  const getCardsNavigationHref = (): string =>
    withCardListView(
      `/cards/${sidebarRegion}`,
      getCardListViewFromSearchParams(page.url.searchParams)
    );

  type ContentSiteNavigationItem = {
    label: string;
    href: string;
    active: boolean;
    icon: string;
    groupId?: SidebarGroupId;
  };

  const navigationLinks = $derived<ContentSiteNavigationItem[]>([
    {
      label: homeLabel,
      href: "/",
      active: page.url.pathname === "/",
      icon: "mdi:home-variant-outline"
    },
    {
      label: gameNewsLabel,
      href: `/news/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/news/"),
      icon: "mdi:information-outline"
    },
    {
      label: charactersLabel,
      icon: "mdi:account-group",
      href: `/characters/${sidebarRegion}`,
      active:
        page.url.pathname.startsWith("/characters/") ||
        page.url.pathname.startsWith("/character/") ||
        page.url.pathname.startsWith("/unit/"),
      groupId: "library"
    },
    {
      label: cardsLabel,
      icon: "mdi:cards-outline",
      href: getCardsNavigationHref(),
      active: page.url.pathname.startsWith("/cards/"),
      groupId: "library"
    },
    {
      label: songsLabel,
      icon: "mdi:music-note-outline",
      href: `/musics/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/music/") || page.url.pathname.startsWith("/musics/"),
      groupId: "library"
    },
    {
      label: eventsLabel,
      href: `/events/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/events/") || page.url.pathname.startsWith("/event/"),
      icon: "mdi:calendar-star",
      groupId: "activities"
    },
    {
      label: gachasLabel,
      href: `/gachas/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/gachas/") || page.url.pathname.startsWith("/gacha/"),
      icon: "mdi:gift-outline",
      groupId: "activities"
    },
    {
      label: virtualLivesLabel,
      icon: "mdi:account-voice",
      href: `/virtual-lives/${sidebarRegion}`,
      active:
        page.url.pathname.startsWith("/virtual-lives/") ||
        page.url.pathname.startsWith("/virtual-live/"),
      groupId: "activities"
    },
    {
      label: supportLabel,
      href: resolve("support"),
      active: page.url.pathname === resolve("support"),
      icon: "mdi:hand-heart",
      groupId: "project"
    }
  ]);
  // Sister-site entries; each is hidden while its site's base URL is not configured.
  const moreSitesItems = $derived<ContentSiteSidebarItem[]>(
    [
      {
        label: storyReaderLabel,
        href: getStoryReaderHref(),
        icon: "mdi:book-open-variant-outline"
      },
      { label: live2dLabel, href: getLive2dHref(), icon: "mdi:drama-masks" },
      { label: chibiLabel, href: getChibiHref(), icon: "mdi:human-child" },
      {
        label: eventTrackerLabel,
        href: getEventTrackerSiteHref(sidebarRegion),
        icon: "mdi:chart-line"
      },
      {
        label: musicRecommenderLabel,
        href: getMusicRecommenderHref(),
        icon: "mdi:playlist-music-outline"
      }
    ].flatMap(({ href, ...item }) =>
      href ? [{ ...item, href, external: true, groupId: "moreSites" as const }] : []
    )
  );
  const sidebarItems = $derived<ContentSiteSidebarItem[]>([
    navigationLinks[0],
    navigationLinks[1],
    {
      type: "section",
      label: libraryLabel,
      groupId: "library"
    },
    navigationLinks[2],
    navigationLinks[3],
    navigationLinks[4],
    {
      label: comicsLabel,
      href: `/comics/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/comics/"),
      icon: "mdi:book-open-page-variant-outline",
      groupId: "library"
    },
    {
      label: costumesLabel,
      href: `/costumes/${sidebarRegion}`,
      active:
        page.url.pathname.startsWith("/costumes/") || page.url.pathname.startsWith("/costume/"),
      icon: "mdi:hanger",
      groupId: "library"
    },
    {
      type: "section",
      label: activitiesLabel,
      groupId: "activities"
    },
    navigationLinks[5],
    navigationLinks[6],
    navigationLinks[7],
    {
      type: "section",
      label: progressionLabel,
      groupId: "progression"
    },
    {
      label: missionsLabel,
      href: `/missions/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/missions/"),
      icon: "mdi:playlist-check",
      groupId: "progression"
    },
    {
      label: honorsLabel,
      href: `/honors/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/honors/"),
      icon: "mdi:medal-outline",
      groupId: "progression"
    },
    {
      label: stampsLabel,
      href: `/stamps/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/stamps/"),
      icon: "mdi:sticker-emoji",
      groupId: "progression"
    },
    { type: "section", label: mysekaiLabel, groupId: "mysekai" },
    {
      label: mysekaiFixturesLabel,
      href: `/mysekai/fixtures/${sidebarRegion}`,
      active:
        page.url.pathname.startsWith("/mysekai/fixtures/") ||
        page.url.pathname.startsWith("/mysekai/fixture/"),
      icon: "mdi:sofa-outline",
      groupId: "mysekai"
    },
    {
      label: mysekaiMaterialsLabel,
      href: `/mysekai/materials/${sidebarRegion}`,
      active:
        page.url.pathname.startsWith("/mysekai/materials/") ||
        page.url.pathname.startsWith("/mysekai/material/"),
      icon: "mdi:pine-tree-variant-outline",
      groupId: "mysekai"
    },
    {
      label: mysekaiSoundtracksLabel,
      href: `/mysekai/soundtracks/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/mysekai/soundtracks/"),
      icon: "mdi:album",
      groupId: "mysekai"
    },
    {
      label: mysekaiShopLabel,
      href: `/mysekai/shop/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/mysekai/shop/"),
      icon: "mdi:storefront-outline",
      groupId: "mysekai"
    },
    {
      label: mysekaiPhotoFramesLabel,
      href: `/mysekai/photo-frames/${sidebarRegion}`,
      active: page.url.pathname.startsWith("/mysekai/photo-frames/"),
      icon: "mdi:image-frame",
      groupId: "mysekai"
    },
    {
      type: "section",
      label: projectLabel,
      groupId: "project"
    },
    navigationLinks[navigationLinks.length - 1],
    {
      label: layoutTranslate("updates.title"),
      href: resolve("updates"),
      active: page.url.pathname === resolve("updates"),
      icon: "mdi:information-outline",
      groupId: "project"
    },
    ...(moreSitesItems.length > 0
      ? [
          { type: "section" as const, label: moreSitesLabel, groupId: "moreSites" as const },
          ...moreSitesItems
        ]
      : [])
  ]);
  const quickNavigationItems = $derived<ContentSiteNavigationItem[]>([
    navigationLinks[0],
    navigationLinks[1],
    navigationLinks[3],
    navigationLinks[4],
    navigationLinks[5],
    navigationLinks[6]
  ]);
  const isHomeRoute = $derived(page.url.pathname === resolve("/"));
  const siteVersion = $derived(resolveSiteVersion(data.siteVersion));
  const activeSiteUpdate = $derived(getSiteUpdateForVersion(siteVersion));
  const deploymentUpdate = new DeploymentUpdateMonitor({
    clientVersion,
    // SvelteKit serves the build name at `<appDir>/version.json`; content-site keeps the
    // default `_app` app directory.
    versionUrl: `${resolve("/")}_app/version.json`
  });
  // A newer deployment supersedes the curated notice for the version this tab runs:
  // after reloading, the curated notice describes the new version instead.
  const showDeploymentUpdateNotice = $derived(deploymentUpdate.visible && !isOnboardingDialogOpen);
  const showSiteUpdateNotice = $derived(
    hasSeenOnboarding &&
      !isOnboardingDialogOpen &&
      seenSiteVersion !== siteVersion &&
      deploymentUpdate.deployedVersion === null
  );
  // The home page draws the curated notice under its own top row; only one place renders it.
  const homeRendersSiteUpdateNotice = $derived(isHomeRoute && !page.error);
  setHomeSiteUpdateNotice(() => (showSiteUpdateNotice ? siteUpdateNotice : null));
  const themeModeLabel = $derived(layoutTranslate(`themeMode.${themeMode}`, themeMode));
  const resolvedThemeLabel = $derived(layoutTranslate(`themeMode.${resolvedTheme}`, resolvedTheme));
  const uiLocaleDisplayLabel = $derived(`${uiLocaleNameByCode[uiLocale]}(${uiLocale})`);
  const languagePickerLabels = $derived({
    list: interfaceLanguageLabel,
    search: searchLanguagesLabel,
    searchPlaceholder: searchLanguagesPlaceholder,
    suggested: suggestedLanguagesLabel,
    allLanguages: allLanguagesLabel,
    noMatch: noMatchingLanguageLabel
  });
  // Language names in the current UI language, so "日语" or "German" both find a language.
  const uiLocaleDisplayNames = $derived(getUiLocaleDisplayNames(uiLocale));
  const filterLanguagePickerLocales = (query: string): SupportedUiLocale[] =>
    filterUiLocales(query, { displayNames: uiLocaleDisplayNames });
  const suggestLanguagePickerLocales = (tags: readonly string[]): SupportedUiLocale[] =>
    suggestUiLocales(tags, { exclude: [uiLocale] });
  const onboardingSteps = $derived([
    ...(isHomeRoute
      ? [
          {
            icon: "mdi:calendar-star",
            target: "home-current-events",
            title: layoutTranslate("onboarding.steps.home.currentEvents.title"),
            description: layoutTranslate("onboarding.steps.home.currentEvents.description")
          },
          {
            icon: "mdi:view-grid-outline",
            target: "home-catalogue-directory",
            title: layoutTranslate("onboarding.steps.home.catalogueDirectory.title"),
            description: layoutTranslate("onboarding.steps.home.catalogueDirectory.description")
          },
          {
            icon: "mdi:clock-outline",
            target: "home-latest-data",
            title: layoutTranslate("onboarding.steps.home.latestData.title"),
            description: layoutTranslate("onboarding.steps.home.latestData.description")
          },
          {
            icon: "mdi:information-outline",
            target: "home-game-news",
            title: layoutTranslate("onboarding.steps.home.gameNews.title"),
            description: layoutTranslate("onboarding.steps.home.gameNews.description")
          }
        ]
      : [
          {
            icon: "mdi:home-variant-outline",
            target: "home-entry",
            title: layoutTranslate("onboarding.steps.home.entryTitle"),
            description: layoutTranslate("onboarding.steps.home.entryDescription")
          }
        ]),
    {
      icon: "mdi:cards-outline",
      target: "sidebar-library",
      title: layoutTranslate("onboarding.steps.sidebar.library.title"),
      description: layoutTranslate("onboarding.steps.sidebar.library.description")
    },
    {
      icon: "mdi:calendar-star",
      target: "sidebar-activities",
      title: layoutTranslate("onboarding.steps.sidebar.activities.title"),
      description: layoutTranslate("onboarding.steps.sidebar.activities.description")
    },
    {
      icon: "mdi:playlist-check",
      target: "sidebar-progression",
      title: layoutTranslate("onboarding.steps.sidebar.progression.title"),
      description: layoutTranslate("onboarding.steps.sidebar.progression.description")
    },
    {
      icon: "mdi:map-search-outline",
      target: "sidebar-mysekai",
      title: layoutTranslate("onboarding.steps.sidebar.mysekai.title"),
      description: layoutTranslate("onboarding.steps.sidebar.mysekai.description")
    },
    {
      icon: "mdi:hand-heart",
      target: "sidebar-project",
      title: layoutTranslate("onboarding.steps.sidebar.project.title"),
      description: layoutTranslate("onboarding.steps.sidebar.project.description")
    },
    {
      icon: "mdi:cog-outline",
      target: "settings",
      title: layoutTranslate("onboarding.steps.settings.title"),
      description: layoutTranslate("onboarding.steps.settings.description")
    },
    {
      icon: "mdi:earth",
      target: "region",
      title: layoutTranslate("onboarding.steps.region.title"),
      description: layoutTranslate("onboarding.steps.region.description")
    },
    {
      icon: "mdi:cog-outline",
      target: "content-display-spoiler",
      title: showSpoilerContentLabel,
      description: layoutTranslate("onboarding.steps.contentDisplay.showSpoilerContent.description")
    },
    ...(onboardingMosaicStepEnabled
      ? [
          {
            icon: "mdi:cog-outline",
            target: "content-display-mosaic",
            title: mosaickedSpoilerContentLabel,
            description: layoutTranslate("settings.mosaickedSpoilerContentDescription")
          }
        ]
      : []),
    {
      icon: "mdi:cog-outline",
      target: "content-display-low-motion",
      title: lowMotionModeLabel,
      description: layoutTranslate("settings.lowMotionModeDescription")
    },
    {
      icon: "mdi:cog-outline",
      target: "content-display-ongoing-first",
      title: ongoingFirstLabel,
      description: layoutTranslate("settings.ongoingFirstDescription")
    },
    {
      icon: "mdi:palette-outline",
      target: "theme-trigger",
      title: layoutTranslate("onboarding.steps.theme.triggerTitle"),
      description: layoutTranslate("onboarding.steps.theme.triggerDescription")
    },
    {
      icon: "mdi:palette-outline",
      target: "theme",
      title: layoutTranslate("onboarding.steps.theme.title"),
      description: layoutTranslate("onboarding.steps.theme.description")
    },
    {
      icon: "mdi:translate",
      target: "language-trigger",
      title: layoutTranslate("onboarding.steps.language.triggerTitle"),
      description: layoutTranslate("onboarding.steps.language.triggerDescription")
    },
    {
      icon: "mdi:translate",
      target: "language",
      title: layoutTranslate("onboarding.steps.language.title"),
      description: layoutTranslate("onboarding.steps.language.description")
    }
  ]);

  $effect(() => {
    const locale = uiLocale;
    document.documentElement.lang = locale;
    document.documentElement.dir = getUiLocaleDirection(locale);
  });

  $effect(() => {
    const requestId = ++translationRequestId;
    const messagesOrPromise = data.i18nMessages;
    const localeRequestToken = requestI18nLocale();
    void refreshTranslations(uiLocale, messagesOrPromise, requestId, localeRequestToken);
  });

  const stopLocaleProgressTimers = (): void => {
    if (localeLoadingInterval !== null) {
      clearInterval(localeLoadingInterval);
      localeLoadingInterval = null;
    }

    if (localeProgressResetTimeout !== null) {
      clearTimeout(localeProgressResetTimeout);
      localeProgressResetTimeout = null;
    }
  };

  const startLocaleProgress = (): void => {
    if (typeof window === "undefined") {
      return;
    }

    stopLocaleProgressTimers();
    localeLoadingProgress = 8;

    localeLoadingInterval = setInterval(() => {
      // Smoothly approach 92% until remote dictionary loading finishes.
      const remaining = 92 - localeLoadingProgress;
      if (remaining <= 0) {
        return;
      }

      const step = Math.max(1, Math.ceil(remaining * 0.18));
      localeLoadingProgress = Math.min(92, localeLoadingProgress + step);
    }, 140);
  };

  const finishLocaleProgress = (): void => {
    if (typeof window === "undefined") {
      return;
    }

    stopLocaleProgressTimers();

    if (localeLoadingProgress === 0) {
      return;
    }

    localeLoadingProgress = 100;
    localeProgressResetTimeout = setTimeout(() => {
      localeLoadingProgress = 0;
      localeProgressResetTimeout = null;
    }, 220);
  };

  $effect(() => {
    if ($isLocaleLoading) {
      startLocaleProgress();
      return;
    }

    finishLocaleProgress();
  });

  const applyTranslations = (translate: (key: string) => string): void => {
    homeLabel = translate("home");
    openSidebarLabel = translate("aria.openSidebar");
    closeSidebarLabel = translate("aria.closeSidebar");
    collapseSidebarLabel = translate("aria.collapseSidebar");
    expandSidebarLabel = translate("aria.expandSidebar");
    skipToMainLabel = translate("aria.skipToMainContent");
    navigationLoadingLabel = translate("aria.loadingPage");
    sidebarLabel = translate("navigation.sidebarTitle");
    libraryLabel = translate("navigation.library");
    activitiesLabel = translate("navigation.activities");
    progressionLabel = translate("navigation.progression");
    projectLabel = translate("navigation.project");
    moreSitesLabel = translate("navigation.moreSites");
    storyReaderLabel = translate("navigation.storyReader");
    live2dLabel = translate("navigation.live2d");
    chibiLabel = translate("navigation.chibi");
    eventTrackerLabel = translate("eventTrackerLink");
    musicRecommenderLabel = translate("navigation.musicRecommender");
    gameNewsLabel = translate("navigation.gameNews");
    charactersLabel = translate("navigation.characters");
    cardsLabel = translate("navigation.cards");
    songsLabel = translate("navigation.songs");
    eventsLabel = translate("navigation.events");
    gachasLabel = translate("navigation.gachas");
    virtualLivesLabel = translate("navigation.virtualLives");
    missionsLabel = translate("navigation.missions");
    honorsLabel = translate("navigation.honors");
    stampsLabel = translate("navigation.stamps");
    comicsLabel = translate("navigation.comics");
    costumesLabel = translate("navigation.costumes");
    mysekaiLabel = translate("navigation.mysekai");
    mysekaiFixturesLabel = translate("navigation.mysekaiFixtures");
    mysekaiMaterialsLabel = translate("navigation.mysekaiMaterials");
    mysekaiSoundtracksLabel = translate("navigation.mysekaiSoundtracks");
    mysekaiShopLabel = translate("navigation.mysekaiShop");
    mysekaiPhotoFramesLabel = translate("navigation.mysekaiPhotoFrames");
    titlePreviewLabels = titlePreviewLabelsFrom(translate);
    supportLabel = translate("navigation.support");
    quickNavigationLabel = translate("navigation.quickNavigation");
    settingsLabel = translate("settings.title");
    themeControlLabel = translate("settings.appearance");
    themePaletteLabel = translate("settings.theme");
    gameContentRegionLabel = translate("settings.gameContentRegion");
    interfaceLanguageLabel = translate("settings.interfaceLanguage");
    searchLanguagesLabel = translate("settings.searchLanguages");
    searchLanguagesPlaceholder = translate("settings.searchLanguagesPlaceholder");
    suggestedLanguagesLabel = translate("settings.suggestedLanguages");
    allLanguagesLabel = translate("settings.allLanguages");
    noMatchingLanguageLabel = translate("settings.noMatchingLanguage");
    dialogCloseLabel = translate("closeLabel");
    contentDisplayLabel = translate("settings.contentDisplay");
    showSpoilerContentLabel = translate("settings.showSpoilerContent");
    mosaickedSpoilerContentLabel = translate("settings.mosaickedSpoilerContent");
    lowMotionModeLabel = translate("settings.lowMotionMode");
    ongoingFirstLabel = translate("settings.ongoingFirst");
    backToTopLabel = translate("backToTopLabel");
    loadingLanguagePackLabel = translate("loadingLanguagePack");
    switchThemeAriaLabel = translate("aria.switchTheme");
    switchUiLanguageCurrentLabel = translate("aria.switchUiLanguageCurrent");
    themeNameLabels = {
      default: translate("themeName.default"),
      sakura: translate("themeName.sakura"),
      mint: translate("themeName.mint")
    };
  };

  const refreshTranslations = async (
    localeValue: string,
    messagesOrPromise: typeof data.i18nMessages,
    requestId: number,
    localeRequestToken: ReturnType<typeof requestI18nLocale>
  ): Promise<void> => {
    let messages: Record<string, string>;
    try {
      messages = await messagesOrPromise;
    } catch {
      return;
    }
    if (requestId !== translationRequestId) return;
    const resolvedLocale = await setI18nLocale(localeValue, messages, localeRequestToken);
    if (requestId !== translationRequestId) return;
    currentLayoutMessages = messages;
    applyTranslations(createI18nTranslator(resolvedLocale, messages));
  };

  const getSystemTheme = (): ResolvedTheme =>
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const resolveThemeMode = (themeModeValue: ThemeMode): ResolvedTheme =>
    themeModeValue === "auto" ? getSystemTheme() : themeModeValue;

  const applyTheme = (nextThemeName: ThemeName, nextThemeMode: ThemeMode): void => {
    const nextResolvedTheme = resolveThemeMode(nextThemeMode);
    document.documentElement.setAttribute("data-theme", nextThemeName);
    document.documentElement.classList.toggle("dark", nextResolvedTheme === "dark");
    persistThemePreferences(nextThemeName, nextThemeMode);
    themeName = nextThemeName;
    resolvedTheme = nextResolvedTheme;
    themeMode = nextThemeMode;
  };

  const handleSystemThemeChange = (): void => {
    if (themeMode === "auto") {
      const nextResolvedTheme = getSystemTheme();
      document.documentElement.classList.toggle("dark", nextResolvedTheme === "dark");
      resolvedTheme = nextResolvedTheme;
    }
  };

  const resolvePreferredTheme = (): ThemeMode => {
    const storedTheme = readThemePreference(THEME_STORAGE_KEY);
    if (storedTheme === "light" || storedTheme === "dark" || storedTheme === "auto") {
      return storedTheme;
    }

    return "auto";
  };

  const resolvePreferredThemeName = (): ThemeName => {
    const storedThemeName = readThemePreference(THEME_NAME_STORAGE_KEY);
    if (
      storedThemeName === "default" ||
      storedThemeName === "sakura" ||
      storedThemeName === "mint"
    ) {
      return storedThemeName;
    }

    return "default";
  };

  const readThemePreference = (storageKey: string): string | null => {
    try {
      return localStorage.getItem(storageKey);
    } catch {
      return null;
    }
  };

  const persistThemePreferences = (nextThemeName: ThemeName, nextThemeMode: ThemeMode): void => {
    try {
      localStorage.setItem(THEME_NAME_STORAGE_KEY, nextThemeName);
      localStorage.setItem(THEME_STORAGE_KEY, nextThemeMode);
    } catch {
      // Storage can be unavailable in privacy-restricted browsing contexts.
    }
  };

  const resolvePreferredContentDisplaySettings = (): ContentDisplaySettingsState => {
    const defaultSettings: ContentDisplaySettingsState = {
      showSpoilerContent: false,
      mosaickedSpoilerContent: true,
      lowMotionMode:
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches,
      ongoingFirst: true
    };
    let storedSettings: string | null;
    try {
      storedSettings = localStorage.getItem(CONTENT_DISPLAY_STORAGE_KEY);
    } catch {
      return defaultSettings;
    }

    if (!storedSettings) {
      return defaultSettings;
    }

    try {
      const parsed = JSON.parse(storedSettings) as Partial<ContentDisplaySettingsState>;
      return {
        showSpoilerContent: parsed.showSpoilerContent === true,
        mosaickedSpoilerContent:
          parsed.mosaickedSpoilerContent === false
            ? false
            : defaultSettings.mosaickedSpoilerContent,
        lowMotionMode:
          typeof parsed.lowMotionMode === "boolean"
            ? parsed.lowMotionMode
            : defaultSettings.lowMotionMode,
        ongoingFirst:
          typeof parsed.ongoingFirst === "boolean"
            ? parsed.ongoingFirst
            : defaultSettings.ongoingFirst
      };
    } catch {
      return defaultSettings;
    }
  };

  const persistContentDisplaySettings = (): void => {
    try {
      localStorage.setItem(
        CONTENT_DISPLAY_STORAGE_KEY,
        JSON.stringify({
          showSpoilerContent: contentDisplaySettings.showSpoilerContent,
          mosaickedSpoilerContent: contentDisplaySettings.mosaickedSpoilerContent,
          lowMotionMode: contentDisplaySettings.lowMotionMode,
          ongoingFirst: contentDisplaySettings.ongoingFirst
        })
      );
    } catch {
      // Storage can be unavailable in privacy-restricted browsing contexts.
    }
  };

  const applyMotionPreference = (): void => {
    document.documentElement.toggleAttribute(
      "data-low-motion",
      contentDisplaySettings.lowMotionMode
    );
  };

  const getThemeModeIcon = (themeModeValue: ThemeMode): string => {
    if (themeModeValue === "auto") {
      return "mdi:brightness-auto";
    }

    return themeModeValue === "light" ? "mdi:white-balance-sunny" : "mdi:weather-night";
  };

  const getThemeButtonTitle = (): string => {
    const modeLabel =
      themeMode === "auto" ? `${themeModeLabel} (${resolvedThemeLabel})` : themeModeLabel;

    return `${themePaletteLabel}: ${getThemeNameLabel(themeName)} / ${modeLabel}`;
  };

  const handleShowSpoilerContentChange = (event: Event): void => {
    contentDisplaySettings.showSpoilerContent = (event.currentTarget as HTMLInputElement).checked;
    persistContentDisplaySettings();
  };

  const handleMosaickedSpoilerContentChange = (event: Event): void => {
    contentDisplaySettings.mosaickedSpoilerContent = (
      event.currentTarget as HTMLInputElement
    ).checked;
    persistContentDisplaySettings();
  };

  const handleLowMotionModeChange = (event: Event): void => {
    contentDisplaySettings.lowMotionMode = (event.currentTarget as HTMLInputElement).checked;
    applyMotionPreference();
    persistContentDisplaySettings();
  };

  const handleOngoingFirstChange = (event: Event): void => {
    contentDisplaySettings.ongoingFirst = (event.currentTarget as HTMLInputElement).checked;
    persistContentDisplaySettings();
  };

  const setPreferredRegion = (region: SupportedRegion): void => {
    try {
      persistPreferredRegion(region);
    } catch {
      preferredRegion = normalizeRegion(region, DEFAULT_REGION);
    }
  };

  const closeSettingsMenus = (): void => {
    isDesktopSettingsMenuOpen = false;
    isDesktopThemeMenuOpen = false;
    isMobileSettingsMenuOpen = false;
    isLocaleMenuOpen = false;
  };

  const openOnboarding = (): void => {
    closeSettingsMenus();
    onboardingMosaicStepEnabled = contentDisplaySettings.showSpoilerContent;
    isOnboardingDialogOpen = true;
  };

  let onboardingSession: {
    drawerOpen: boolean;
    scrollX: number;
    scrollY: number;
    drawerScrollTop: number;
  } | null = null;
  let onboardingPreparation = 0;

  const getOnboardingDrawer = (): HTMLInputElement | null =>
    document.getElementById(CONTENT_SITE_DRAWER_ID) as HTMLInputElement | null;

  const setOnboardingDrawer = (checked: boolean): void => {
    const drawer = getOnboardingDrawer();
    if (!drawer || drawer.checked === checked) return;
    drawer.checked = checked;
    drawer.dispatchEvent(new Event("change", { bubbles: true }));
  };

  const isOnboardingTargetVisible = (target: HTMLElement): boolean => {
    const rect = target.getBoundingClientRect();
    const style = getComputedStyle(target);

    return (
      target.getClientRects().length > 0 &&
      rect.width > 0 &&
      rect.height > 0 &&
      rect.bottom > 0 &&
      rect.top < window.innerHeight &&
      rect.right > 0 &&
      rect.left < window.innerWidth &&
      style.visibility !== "hidden" &&
      style.display !== "none"
    );
  };

  const getOnboardingSidebarGroupId = (target: string): SidebarGroupId | null => {
    const groupId = target.startsWith("sidebar-") ? target.slice("sidebar-".length) : "";

    return ["library", "activities", "progression", "mysekai", "project"].includes(groupId)
      ? (groupId as SidebarGroupId)
      : null;
  };

  // Resolve shared shell targets by its stable panel ID and real group markers.
  // No translated labels, DOM indexes, or temporary mutations are needed.
  const resolveOnboardingTarget = (target: string): HTMLElement | readonly HTMLElement[] | null => {
    if (target === "theme-trigger" || target === "language-trigger") {
      const mobile = window.matchMedia("(max-width: 639px)").matches;
      const trigger = mobile
        ? mobileSettingsButton
        : target === "theme-trigger"
          ? desktopThemeButton
          : localeButton;
      return trigger && isOnboardingTargetVisible(trigger) ? trigger : null;
    }
    if (target === "home-entry") {
      const panel = document.getElementById(`${CONTENT_SITE_DRAWER_ID}-panel`);

      return (
        [...(panel?.querySelectorAll<HTMLElement>("a[href]") ?? [])].find(
          (link) => link.getAttribute("href") === resolve("/") && isOnboardingTargetVisible(link)
        ) ?? null
      );
    }

    const groupId = getOnboardingSidebarGroupId(target);
    if (groupId) {
      const panel = document.getElementById(`${CONTENT_SITE_DRAWER_ID}-panel`);
      const groupTargets = [
        ...(panel?.querySelectorAll<HTMLElement>(`[data-sidebar-group="${groupId}"]`) ?? [])
      ];
      return groupTargets.length > 0 ? groupTargets : null;
    }

    return (
      [...document.querySelectorAll<HTMLElement>(`[data-onboarding-target="${target}"]`)].find(
        isOnboardingTargetVisible
      ) ?? null
    );
  };

  const cleanupOnboarding = (): void => {
    onboardingPreparation += 1;
    const session = onboardingSession;
    onboardingSession = null;
    if (!session) return;
    setOnboardingDrawer(session.drawerOpen);
    const drawerScroller = document.getElementById(
      `${CONTENT_SITE_DRAWER_ID}-panel`
    )?.parentElement;
    if (drawerScroller) drawerScroller.scrollTop = session.drawerScrollTop;
    window.scrollTo({ left: session.scrollX, top: session.scrollY, behavior: "instant" });
  };

  // Tour-owned menus and drawer never change saved preferences or navigate.
  const prepareOnboardingStep = async (stepIndex: number): Promise<void> => {
    if (!isOnboardingDialogOpen) return;
    const preparation = ++onboardingPreparation;
    const panel = document.getElementById(`${CONTENT_SITE_DRAWER_ID}-panel`);
    onboardingSession ??= {
      drawerOpen: getOnboardingDrawer()?.checked ?? false,
      scrollX: window.scrollX,
      scrollY: window.scrollY,
      drawerScrollTop: panel?.parentElement?.scrollTop ?? 0
    };
    const targetName = onboardingSteps[stepIndex]?.target;
    closeSettingsMenus();
    const rail = window.matchMedia("(min-width: 1280px)").matches;
    const mobile = window.matchMedia("(max-width: 639px)").matches;
    const needsDrawer =
      getOnboardingSidebarGroupId(targetName ?? "") !== null ||
      (targetName === "home-entry" && !rail);

    if (!rail) setOnboardingDrawer(needsDrawer);
    const needsSettingsPanel =
      targetName === "region" || targetName?.startsWith("content-display-") === true;
    if (needsSettingsPanel || targetName === "theme" || targetName === "language") {
      if (mobile) isMobileSettingsMenuOpen = true;
      else if (needsSettingsPanel) isDesktopSettingsMenuOpen = true;
      else if (targetName === "theme") isDesktopThemeMenuOpen = true;
      else isLocaleMenuOpen = true;
    }
    await tick();
    // Measure the final drawer position, not its off-screen transition frame.
    // On the desktop rail, the tour expands a collapsed rail; wait for its width change.
    if (panel && (rail || needsDrawer) && typeof panel.getAnimations === "function") {
      await Promise.allSettled(panel.getAnimations().map((animation) => animation.finished));
    }
    if (!isOnboardingDialogOpen || preparation !== onboardingPreparation) return;
    if (targetName?.startsWith("home-")) {
      const home = document.querySelector<HTMLElement>(`[data-onboarding-target="${targetName}"]`);
      const rect = home?.getBoundingClientRect();
      if (
        home &&
        rect &&
        (rect.top < 100 || rect.bottom > window.innerHeight - 100) &&
        typeof home.scrollIntoView === "function"
      ) {
        home.scrollIntoView({ block: "center", behavior: "instant" });
      }
    }
    const groupId = getOnboardingSidebarGroupId(targetName ?? "");
    if (needsDrawer && groupId && panel) {
      const groupTargets = [
        ...panel.querySelectorAll<HTMLElement>(`[data-sidebar-group="${groupId}"]`)
      ];
      const scroller = panel.parentElement;
      if (groupTargets.length > 0 && scroller) {
        const scrollerRect = scroller.getBoundingClientRect();
        const firstTop = Math.min(...groupTargets.map((item) => item.getBoundingClientRect().top));
        const lastBottom = Math.max(
          ...groupTargets.map((item) => item.getBoundingClientRect().bottom)
        );
        const groupHeight = lastBottom - firstTop;
        const viewportHeight = scroller.clientHeight || scrollerRect.height;
        const groupFits = groupHeight <= viewportHeight - 32;
        const targetTop = scrollerRect.top + 16;
        const targetBottom = scrollerRect.bottom - 16;
        if (groupFits && firstTop < targetTop) {
          scroller.scrollTop += firstTop - targetTop;
        } else if (groupFits && lastBottom > targetBottom) {
          scroller.scrollTop += lastBottom - targetBottom;
        } else if (!groupFits && firstTop < targetTop) {
          scroller.scrollTop += firstTop - targetTop;
        }
      }
    }

    if (needsSettingsPanel || (mobile && (targetName === "theme" || targetName === "language"))) {
      const menu = document.getElementById(
        mobile ? MOBILE_SETTINGS_MENU_ID : DESKTOP_SETTINGS_MENU_ID
      );
      const target = menu?.querySelector<HTMLElement>(`[data-onboarding-target="${targetName}"]`);
      if (target && menu) {
        const menuRect = menu.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();
        menu.scrollTop += targetRect.top - menuRect.top - 12;
      }
    }
  };

  const restoreOnboardingFocus = (): void => {
    void tick().then(() => {
      const mobile = window.matchMedia("(max-width: 639px)").matches;
      (mobile ? mobileSettingsButton : desktopSettingsButton)?.focus({ preventScroll: true });
    });
  };

  const markCurrentSiteVersionSeen = (): void => {
    writeSeenSiteVersion(siteVersion);
    seenSiteVersion = siteVersion;
  };

  const handleOnboardingDismiss = (): void => {
    writeOnboardingSeen();
    hasSeenOnboarding = true;
    isOnboardingDialogOpen = false;
    closeSettingsMenus();
    cleanupOnboarding();
    restoreOnboardingFocus();
  };

  const navigateToUpdates = (): void => {
    closeSettingsMenus();
    markCurrentSiteVersionSeen();
    void goto(resolve("updates"));
  };

  const getThemeNameLabel = (themeNameValue: ThemeName): string => {
    return themeNameLabels[themeNameValue];
  };

  const closeDropdownIfClickedOutside = (
    element: HTMLElement | null,
    target: EventTarget | null,
    close: () => void
  ): void => {
    if (target instanceof Node && element?.contains(target)) {
      return;
    }

    close();
  };

  const closeOpenMenus = (focusTrigger = false): boolean => {
    if (isMobileSettingsMenuOpen) {
      isMobileSettingsMenuOpen = false;
      if (focusTrigger) {
        mobileSettingsButton?.focus();
      }
      return true;
    }

    if (isDesktopSettingsMenuOpen) {
      isDesktopSettingsMenuOpen = false;
      if (focusTrigger) {
        desktopSettingsButton?.focus();
      }
      return true;
    }

    if (isDesktopThemeMenuOpen) {
      isDesktopThemeMenuOpen = false;
      if (focusTrigger) {
        desktopThemeButton?.focus();
      }
      return true;
    }

    if (isLocaleMenuOpen) {
      isLocaleMenuOpen = false;
      if (focusTrigger) {
        localeButton?.focus();
      }
      return true;
    }

    return false;
  };

  const setUiLocale = async (localeValue: string): Promise<void> => {
    const nextLocale = normalizeUiLocale(localeValue, DEFAULT_UI_LOCALE);
    if (nextLocale === uiLocale) {
      return;
    }

    uiLocale = nextLocale;
    document.cookie = `${UI_LOCALE_COOKIE_NAME}=${nextLocale}; Path=/; Max-Age=31536000; SameSite=Lax`;
    await refreshAll();
  };

  // Reports a failed switch instead of rejecting into the event handler.
  const switchUiLocale = async (localeValue: string): Promise<void> => {
    try {
      await setUiLocale(localeValue);
    } catch (error: unknown) {
      console.error("content-site: failed to switch the interface language", error);
    }
  };

  const openLanguageDialog = (): void => {
    isLanguageDialogModal = true;
    isLanguageDialogOpen = true;
  };

  // Safari does not focus a tapped button, so the dialog cannot restore focus by
  // itself. Prefer the settings row; fall back to a visible settings trigger when
  // the row is gone or hidden (for example after rotating past the sm breakpoint).
  const handleLanguageDialogClose = async (): Promise<void> => {
    isLanguageDialogModal = false;
    await tick();
    for (const trigger of [languageRowButton, mobileSettingsButton, localeButton]) {
      if (!trigger?.isConnected) continue;
      trigger.focus();
      if (document.activeElement === trigger) return;
    }
  };

  const updateBackToTopVisibility = (): void => {
    showBackToTop = window.scrollY > 240;
  };

  const scrollToTop = (): void => {
    if (backToTopAnimationFrame) {
      window.cancelAnimationFrame(backToTopAnimationFrame);
      backToTopAnimationFrame = 0;
    }

    const startY = window.scrollY;
    if (startY <= 0) {
      return;
    }

    if (contentDisplaySettings.lowMotionMode) {
      window.scrollTo({ top: 0 });
      updateBackToTopVisibility();
      return;
    }

    const durationMs = 220;
    const startTime = performance.now();
    const easeOutCubic = (progress: number): number => 1 - Math.pow(1 - progress, 3);

    const animate = (timestamp: number): void => {
      const elapsed = timestamp - startTime;
      const progress = Math.min(1, elapsed / durationMs);
      const easedProgress = easeOutCubic(progress);
      window.scrollTo({ top: startY * (1 - easedProgress) });

      if (progress < 1) {
        backToTopAnimationFrame = window.requestAnimationFrame(animate);
        return;
      }

      backToTopAnimationFrame = 0;
      updateBackToTopVisibility();
    };

    backToTopAnimationFrame = window.requestAnimationFrame(animate);
  };

  $effect(() => {
    if (updated.current) void deploymentUpdate.detect();
  });

  onMount(() => {
    hasSeenOnboarding = readOnboardingSeen();
    seenSiteVersion = readSeenSiteVersion();

    systemThemeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    systemThemeMediaQuery.addEventListener("change", handleSystemThemeChange);
    const preferredThemeName = resolvePreferredThemeName();
    const preferredThemeMode = resolvePreferredTheme();
    const preferredResolvedTheme = resolveThemeMode(preferredThemeMode);
    document.documentElement.setAttribute("data-theme", preferredThemeName);
    document.documentElement.classList.toggle("dark", preferredResolvedTheme === "dark");
    themeName = preferredThemeName;
    themeMode = preferredThemeMode;
    resolvedTheme = preferredResolvedTheme;
    try {
      preferredRegion = resolvePreferredRegion();
    } catch {
      preferredRegion = DEFAULT_REGION;
    }
    const preferredContentDisplaySettings = resolvePreferredContentDisplaySettings();
    contentDisplaySettings.showSpoilerContent = preferredContentDisplaySettings.showSpoilerContent;
    contentDisplaySettings.mosaickedSpoilerContent =
      preferredContentDisplaySettings.mosaickedSpoilerContent;
    contentDisplaySettings.lowMotionMode = preferredContentDisplaySettings.lowMotionMode;
    contentDisplaySettings.ongoingFirst = preferredContentDisplaySettings.ongoingFirst;
    onboardingMosaicStepEnabled = contentDisplaySettings.showSpoilerContent;
    isOnboardingDialogOpen = !hasSeenOnboarding;
    applyMotionPreference();
    persistContentDisplaySettings();
    updateBackToTopVisibility();
    window.addEventListener("scroll", updateBackToTopVisibility, { passive: true });

    const handlePreferredRegionChange = (event: Event): void => {
      preferredRegion = normalizeRegion(
        (event as CustomEvent<SupportedRegion>).detail,
        DEFAULT_REGION
      );
    };
    const handlePreferredRegionStorageChange = (event: StorageEvent): void => {
      if (event.key === PREFERRED_REGION_STORAGE_KEY) {
        preferredRegion = normalizeRegion(event.newValue, DEFAULT_REGION);
      }
    };
    window.addEventListener(PREFERRED_REGION_CHANGE_EVENT, handlePreferredRegionChange);
    window.addEventListener("storage", handlePreferredRegionStorageChange);

    const handleDocumentClick = (event: MouseEvent): void => {
      // The language dialog is modal; its clicks and Escape belong to it.
      if (isOnboardingDialogOpen || isLanguageDialogModal) return;
      const target = event.target;
      // A click that removed its own target (a language option closing the
      // dialog) says nothing about being outside a menu.
      if (!(target instanceof Node) || !target.isConnected) return;
      if (isMobileSettingsMenuOpen) {
        closeDropdownIfClickedOutside(mobileSettingsMenu, target, () => {
          isMobileSettingsMenuOpen = false;
        });
      }
      if (isDesktopSettingsMenuOpen) {
        closeDropdownIfClickedOutside(desktopSettingsMenu, target, () => {
          isDesktopSettingsMenuOpen = false;
        });
      }
      if (isDesktopThemeMenuOpen) {
        closeDropdownIfClickedOutside(desktopThemeMenu, target, () => {
          isDesktopThemeMenuOpen = false;
        });
      }
      if (isLocaleMenuOpen) {
        closeDropdownIfClickedOutside(localeMenu, target, () => {
          isLocaleMenuOpen = false;
        });
      }
    };

    const handleDocumentKeydown = (event: KeyboardEvent): void => {
      if (isOnboardingDialogOpen || isLanguageDialogModal) return;
      if (event.key !== "Escape") {
        return;
      }

      if (closeOpenMenus(true)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("keydown", handleDocumentKeydown);
    const stopDeploymentUpdate = deploymentUpdate.listen(() => updated.current);

    return () => {
      stopDeploymentUpdate();
      cleanupOnboarding();
      stopLocaleProgressTimers();
      if (backToTopAnimationFrame) {
        window.cancelAnimationFrame(backToTopAnimationFrame);
        backToTopAnimationFrame = 0;
      }
      document.removeEventListener("click", handleDocumentClick);
      document.removeEventListener("keydown", handleDocumentKeydown);
      window.removeEventListener("scroll", updateBackToTopVisibility);
      window.removeEventListener(PREFERRED_REGION_CHANGE_EVENT, handlePreferredRegionChange);
      window.removeEventListener("storage", handlePreferredRegionStorageChange);
      systemThemeMediaQuery?.removeEventListener("change", handleSystemThemeChange);
    };
  });
</script>

<svelte:head>
  <title>Sekai Viewer</title>

  <link rel="icon" href={asset("favicon.svg")} type="image/svg+xml" />
</svelte:head>

<GlobalNotificationBanner
  notices={data.globalNotices}
  externalLinkLabel={layoutTranslate("notification.opensInNewWindow")}
/>

{#if $isLocaleLoading || localeLoadingProgress > 0}
  <div class="pointer-events-none fixed inset-x-0 top-2 z-240 flex justify-center px-4">
    <div
      class="w-full max-w-xs rounded-xl border border-base-content/20 bg-base-100/92 px-3 py-2 shadow-lg backdrop-blur-md"
      role="status"
      aria-live="polite"
    >
      <div class="mb-1 flex items-center justify-between gap-2 text-xs font-semibold">
        <span class="inline-flex items-center gap-1.5">
          <span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
          <span>{loadingLanguagePackLabel}</span>
        </span>
        <span>{localeLoadingProgress}%</span>
      </div>
      <progress
        class="progress progress-primary h-1.5 w-full"
        max="100"
        value={localeLoadingProgress}
        aria-label={loadingLanguagePackLabel}
      ></progress>
    </div>
  </div>
{/if}

{#snippet regionSelectorSection()}
  <div class="flex flex-col gap-2" data-onboarding-target="region">
    <span class="px-1 text-xs font-semibold opacity-70">{gameContentRegionLabel}</span>
    <div class="flex flex-wrap gap-1">
      {#each supportedRegions as regionOption (regionOption)}
        <button
          type="button"
          class={`btn btn-sm min-h-11! rounded-lg border-base-content/15 px-3 ${preferredRegion === regionOption ? "btn-primary" : "bg-base-100"}`}
          aria-pressed={preferredRegion === regionOption}
          onclick={() => setPreferredRegion(regionOption)}
        >
          <span>{regionLabels[regionOption]}</span>
        </button>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet contentDisplaySection()}
  <div class="flex flex-col gap-2">
    <span class="px-1 text-xs font-semibold opacity-70">
      {contentDisplayLabel}
    </span>
    <label
      data-onboarding-target="content-display-spoiler"
      class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-base-content/12 bg-base-100/65 px-3 py-2"
    >
      <span class="flex min-w-0 flex-col gap-1 whitespace-normal wrap-break-word">
        <span class="text-sm/snug font-medium">{showSpoilerContentLabel}</span>
      </span>
      <input
        type="checkbox"
        class="toggle toggle-primary shrink-0"
        checked={contentDisplaySettings.showSpoilerContent}
        onchange={handleShowSpoilerContentChange}
        aria-label={showSpoilerContentLabel}
      />
    </label>
    {#if contentDisplaySettings.showSpoilerContent}
      <label
        data-onboarding-target="content-display-mosaic"
        class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-base-content/12 bg-base-100/65 px-3 py-2"
      >
        <span class="flex min-w-0 flex-col gap-1 whitespace-normal wrap-break-word">
          <span class="text-sm/snug font-medium">{mosaickedSpoilerContentLabel}</span>
        </span>
        <input
          type="checkbox"
          class="toggle toggle-primary shrink-0"
          checked={contentDisplaySettings.mosaickedSpoilerContent}
          onchange={handleMosaickedSpoilerContentChange}
          aria-label={mosaickedSpoilerContentLabel}
        />
      </label>
    {/if}
    <label
      data-onboarding-target="content-display-low-motion"
      class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-base-content/12 bg-base-100/65 px-3 py-2"
    >
      <span class="flex min-w-0 flex-col gap-1 whitespace-normal wrap-break-word">
        <span class="text-sm/snug font-medium">{lowMotionModeLabel}</span>
      </span>
      <input
        type="checkbox"
        class="toggle toggle-primary shrink-0"
        checked={contentDisplaySettings.lowMotionMode}
        onchange={handleLowMotionModeChange}
        aria-label={lowMotionModeLabel}
      />
    </label>
    <label
      data-onboarding-target="content-display-ongoing-first"
      class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-xl border border-base-content/12 bg-base-100/65 px-3 py-2"
    >
      <span class="flex min-w-0 flex-col gap-1 whitespace-normal wrap-break-word">
        <span class="text-sm/snug font-medium">{ongoingFirstLabel}</span>
      </span>
      <input
        type="checkbox"
        class="toggle toggle-primary shrink-0"
        checked={contentDisplaySettings.ongoingFirst}
        onchange={handleOngoingFirstChange}
        aria-label={ongoingFirstLabel}
      />
    </label>
  </div>
{/snippet}

{#snippet siteUpdateNotice()}
  <SiteUpdateNotice
    version={siteVersion}
    title={layoutTranslate("updates.notice.title")}
    message={layoutTranslate(activeSiteUpdate.summaryKey)}
    actionLabel={layoutTranslate("updates.notice.readLabel")}
    dismissLabel={layoutTranslate("updates.notice.dismissLabel")}
    onRead={navigateToUpdates}
    onDismiss={markCurrentSiteVersionSeen}
  />
{/snippet}

{#snippet themePalettePreview(themeNameOption: ThemeName)}
  <span
    class="theme-palette-preview size-4 shrink-0 rounded-full border border-base-content/15 bg-primary"
    class:dark={resolvedTheme === "dark"}
    data-theme={themeNameOption}
    aria-hidden="true"
  ></span>
{/snippet}

{#if isDesktopSettingsMenuOpen || isDesktopThemeMenuOpen || isLocaleMenuOpen || isMobileSettingsMenuOpen}
  <div
    class="fixed inset-0 z-30"
    aria-hidden="true"
    onclick={(event) => {
      event.stopPropagation();
      isDesktopSettingsMenuOpen = false;
      isDesktopThemeMenuOpen = false;
      isLocaleMenuOpen = false;
      isMobileSettingsMenuOpen = false;
    }}
  ></div>
{/if}

<ViewerShell
  drawerId={CONTENT_SITE_DRAWER_ID}
  navTitle="Sekai Viewer"
  siteVersion={data.siteVersion}
  desktopRailOpen={true}
  sidebarCollapsed={data.sidebarCollapsed}
  sidebarCollapsedCookieName={SIDEBAR_COLLAPSED_COOKIE_NAME}
  forceSidebarExpanded={isOnboardingDialogOpen}
  {openSidebarLabel}
  {closeSidebarLabel}
  {collapseSidebarLabel}
  {expandSidebarLabel}
  {skipToMainLabel}
  {sidebarLabel}
  {navigationLoadingLabel}
  navigating={navigating.to !== null || pageLeave.leaving}
  {sidebarItems}
  externalLinkLabel={layoutTranslate("notification.opensInNewWindow")}
  showTitle={false}
>
  {#snippet bottomNavigation()}
    <MobileQuickNavigation items={quickNavigationItems} navigationLabel={quickNavigationLabel} />
  {/snippet}

  {#snippet navActions()}
    <div class="relative z-120 hidden items-center gap-2 sm:flex">
      <div
        class="dropdown dropdown-end"
        class:dropdown-open={isDesktopSettingsMenuOpen}
        bind:this={desktopSettingsMenu}
      >
        <button
          bind:this={desktopSettingsButton}
          data-onboarding-target="settings"
          type="button"
          class="btn btn-circle btn-sm touch-target btn-outline border-base-content/20 bg-base-100/65 hover:bg-base-100"
          aria-label={settingsLabel}
          aria-haspopup="dialog"
          aria-expanded={isDesktopSettingsMenuOpen}
          aria-controls={DESKTOP_SETTINGS_MENU_ID}
          title={settingsLabel}
          onclick={() => {
            isDesktopSettingsMenuOpen = !isDesktopSettingsMenuOpen;
          }}
        >
          <Icon icon="mdi:cog-outline" class="size-4" aria-hidden="true" />
        </button>
        {#if isDesktopSettingsMenuOpen}
          <div
            id={DESKTOP_SETTINGS_MENU_ID}
            role="dialog"
            aria-label={settingsLabel}
            class="dropdown-content z-120 mt-3 w-[min(18rem,calc(100vw-2rem))] max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-6rem)] overflow-x-hidden overflow-y-auto rounded-box border border-base-content/15 bg-(--archive-surface-overlay) p-3 shadow-md"
          >
            {@render regionSelectorSection()}

            <div class="my-2 h-px bg-base-content/12"></div>

            {@render contentDisplaySection()}

            <div class="my-2 h-px bg-base-content/12"></div>

            <div class="flex flex-col gap-1">
              <button
                type="button"
                class="btn btn-ghost min-h-11 justify-start gap-2"
                onclick={openOnboarding}
              >
                <Icon icon="mdi:book-open-page-variant-outline" class="size-4" aria-hidden="true" />
                {layoutTranslate("settings.openOnboarding")}
              </button>
            </div>
          </div>
        {/if}
      </div>

      <div
        class="dropdown dropdown-end"
        class:dropdown-open={isDesktopThemeMenuOpen}
        bind:this={desktopThemeMenu}
      >
        <button
          bind:this={desktopThemeButton}
          data-onboarding-target="theme-trigger"
          type="button"
          class="btn btn-circle btn-sm touch-target btn-outline border-base-content/20 bg-base-100/65 hover:bg-base-100"
          aria-label={switchThemeAriaLabel}
          aria-haspopup="true"
          aria-expanded={isDesktopThemeMenuOpen}
          aria-controls={DESKTOP_THEME_MENU_ID}
          title={getThemeButtonTitle()}
          onclick={() => {
            isDesktopThemeMenuOpen = !isDesktopThemeMenuOpen;
          }}
        >
          <Icon icon="mdi:palette-outline" class="size-4" aria-hidden="true" />
        </button>
        {#if isDesktopThemeMenuOpen}
          <ul
            id={DESKTOP_THEME_MENU_ID}
            data-onboarding-target="theme"
            class="menu dropdown-content z-120 mt-3 min-w-max rounded-box border border-base-content/15 bg-(--archive-surface-overlay) p-1 shadow-md"
          >
            <li class="menu-title px-2 py-1 text-xs font-semibold opacity-60">
              {themePaletteLabel}
            </li>
            {#each themeNameOptions as themeNameOption (themeNameOption)}
              <li>
                <button
                  type="button"
                  class={themeName === themeNameOption ? "menu-active font-semibold" : ""}
                  onclick={() => {
                    applyTheme(themeNameOption, themeMode);
                    isDesktopThemeMenuOpen = false;
                  }}
                >
                  {@render themePalettePreview(themeNameOption)}
                  <span>{getThemeNameLabel(themeNameOption)}</span>
                  {#if themeName === themeNameOption}
                    <Icon icon="mdi:check" class="size-4 opacity-80" aria-hidden="true" />
                  {/if}
                </button>
              </li>
            {/each}

            <li class="menu-title mt-2 px-2 py-1 text-xs font-semibold opacity-60">
              {themeControlLabel}
            </li>
            {#each ["auto", "light", "dark"] as themeOption (themeOption)}
              <li>
                <button
                  type="button"
                  class={themeMode === themeOption ? "menu-active font-semibold" : ""}
                  onclick={() => {
                    applyTheme(themeName, themeOption as ThemeMode);
                    isDesktopThemeMenuOpen = false;
                  }}
                >
                  <Icon
                    icon={getThemeModeIcon(themeOption as ThemeMode)}
                    class="size-4 opacity-80"
                    aria-hidden="true"
                  />
                  <span>{layoutTranslate(`themeMode.${themeOption}`, themeOption)}</span>
                  {#if themeMode === themeOption}
                    <Icon icon="mdi:check" class="size-4 opacity-80" aria-hidden="true" />
                  {/if}
                </button>
              </li>
            {/each}
          </ul>
        {/if}
      </div>

      <div
        class="dropdown dropdown-end"
        class:dropdown-open={isLocaleMenuOpen}
        bind:this={localeMenu}
      >
        <button
          bind:this={localeButton}
          data-onboarding-target="language-trigger"
          type="button"
          class="btn btn-circle btn-sm touch-target btn-outline border-base-content/20 bg-base-100/65 hover:bg-base-100 disabled:opacity-75"
          aria-label={`${switchUiLanguageCurrentLabel}: ${uiLocale}`}
          aria-haspopup="dialog"
          aria-expanded={isLocaleMenuOpen}
          aria-controls={LOCALE_MENU_ID}
          title={`${interfaceLanguageLabel}: ${uiLocaleDisplayLabel}`}
          aria-busy={$isLocaleLoading}
          disabled={$isLocaleLoading}
          onclick={() => {
            isLocaleMenuOpen = !isLocaleMenuOpen;
          }}
        >
          <Icon icon="mdi:translate" class="size-3.5 sm:size-4" aria-hidden="true" />
          {#if $isLocaleLoading}
            <span class="loading loading-spinner loading-xs" aria-hidden="true"></span>
          {/if}
        </button>
        {#if isLocaleMenuOpen}
          <div
            id={LOCALE_MENU_ID}
            role="dialog"
            aria-label={interfaceLanguageLabel}
            data-onboarding-target="language"
            class="dropdown-content z-120 mt-3 w-[min(40rem,calc(100vw-2rem))] max-h-[calc(100dvh-6rem)] overflow-x-hidden overflow-y-auto rounded-box border border-base-content/15 bg-(--archive-surface-overlay) p-2 shadow-md"
          >
            <LanguagePicker
              options={languagePickerOptions}
              currentLocale={uiLocale}
              labels={languagePickerLabels}
              filterLocales={filterLanguagePickerLocales}
              suggestLocales={suggestLanguagePickerLocales}
              disabled={$isLocaleLoading}
              autofocus={!isOnboardingDialogOpen}
              onselect={async (code) => {
                await switchUiLocale(code);
                isLocaleMenuOpen = false;
                localeButton?.focus();
              }}
            />
          </div>
        {/if}
      </div>
    </div>

    <div class="sm:hidden">
      <div
        class="dropdown dropdown-end"
        class:dropdown-open={isMobileSettingsMenuOpen}
        bind:this={mobileSettingsMenu}
      >
        <button
          bind:this={mobileSettingsButton}
          data-onboarding-target="settings"
          type="button"
          class="btn btn-circle btn-sm size-11! min-h-11! btn-outline border-base-content/20 bg-base-100/65 hover:bg-base-100"
          aria-label={settingsLabel}
          aria-haspopup="dialog"
          aria-expanded={isMobileSettingsMenuOpen}
          aria-controls={MOBILE_SETTINGS_MENU_ID}
          title={settingsLabel}
          onclick={() => {
            isMobileSettingsMenuOpen = !isMobileSettingsMenuOpen;
          }}
        >
          <Icon icon="mdi:tune-variant" class="size-5" aria-hidden="true" />
        </button>
        {#if isMobileSettingsMenuOpen}
          <div
            id={MOBILE_SETTINGS_MENU_ID}
            role="dialog"
            aria-label={settingsLabel}
            class="dropdown-content z-130 mt-3 w-[min(13rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] max-h-[70vh] overflow-x-hidden overflow-y-auto rounded-box border border-base-content/15 bg-(--archive-surface-overlay) p-2 shadow-md"
          >
            {@render regionSelectorSection()}

            <div class="my-2 h-px bg-base-content/12"></div>

            {@render contentDisplaySection()}

            <div class="my-2 h-px bg-base-content/12"></div>

            <div data-onboarding-target="theme">
              <div class="flex flex-col gap-1">
                <span class="px-1 text-xs font-semibold opacity-70">
                  {themePaletteLabel}
                </span>
                <div class="grid grid-cols-2 gap-1 sm:grid-cols-3">
                  {#each themeNameOptions as themeNameOption (themeNameOption)}
                    <button
                      type="button"
                      class={`btn btn-sm h-auto min-h-12! flex-col justify-center gap-1 rounded-lg border-base-content/15 py-2 ${themeName === themeNameOption ? "btn-primary" : "bg-base-100"}`}
                      onclick={() => {
                        applyTheme(themeNameOption, themeMode);
                      }}
                    >
                      {@render themePalettePreview(themeNameOption)}
                      <span class="text-[0.6rem] font-semibold leading-none"
                        >{getThemeNameLabel(themeNameOption)}</span
                      >
                    </button>
                  {/each}
                </div>
              </div>

              <div class="my-2 h-px bg-base-content/12"></div>

              <div class="flex flex-col gap-1">
                <span class="px-1 text-xs font-semibold opacity-70">
                  {themeControlLabel}
                </span>
                <div class="grid grid-cols-2 gap-1 sm:grid-cols-3">
                  {#each ["auto", "light", "dark"] as themeOption (themeOption)}
                    <button
                      type="button"
                      class={`btn btn-sm h-auto min-h-12! flex-col justify-center gap-1 rounded-lg border-base-content/15 py-2 ${themeMode === themeOption ? "btn-primary" : "bg-base-100"}`}
                      onclick={() => {
                        applyTheme(themeName, themeOption as ThemeMode);
                      }}
                    >
                      <Icon
                        icon={getThemeModeIcon(themeOption as ThemeMode)}
                        class="size-5 shrink-0"
                      />
                      <span class="text-[0.6rem] font-semibold leading-none"
                        >{layoutTranslate(`themeMode.${themeOption}`, themeOption)}</span
                      >
                    </button>
                  {/each}
                </div>
              </div>
            </div>

            <div class="my-2 h-px bg-base-content/12"></div>

            <div class="flex flex-col gap-1">
              <button
                bind:this={languageRowButton}
                type="button"
                data-onboarding-target="language"
                class="btn btn-ghost h-auto min-h-11 justify-between gap-2 p-1 text-start font-normal"
                aria-haspopup="dialog"
                aria-expanded={isLanguageDialogOpen}
                onclick={openLanguageDialog}
              >
                <span class="flex min-w-0 flex-col items-start gap-0.5">
                  <span class="text-xs font-semibold opacity-70">{interfaceLanguageLabel}</span>
                  <span class="wrap-break-word text-sm" lang={uiLocale} dir="auto"
                    >{uiLocaleNameByCode[uiLocale]}</span
                  >
                </span>
                <Icon
                  icon="mdi:chevron-right"
                  class="size-5 shrink-0 opacity-70 rtl:-scale-x-100"
                  aria-hidden="true"
                />
              </button>
              {#if $isLocaleLoading}
                <span class="px-1 text-xs opacity-70">{loadingLanguagePackLabel}</span>
              {/if}
            </div>

            <div class="my-2 h-px bg-base-content/12"></div>

            <div class="flex flex-col gap-1">
              <button
                type="button"
                class="btn btn-ghost min-h-11 justify-start gap-2"
                onclick={openOnboarding}
              >
                <Icon icon="mdi:book-open-page-variant-outline" class="size-4" aria-hidden="true" />
                {layoutTranslate("settings.openOnboarding")}
              </button>
            </div>
          </div>
        {/if}
      </div>
    </div>
    <!-- Outside the sm:hidden subtree, so the open modal stays visible past the breakpoint. -->
    <LanguagePickerDialog
      bind:open={isLanguageDialogOpen}
      title={interfaceLanguageLabel}
      closeLabel={dialogCloseLabel}
      options={languagePickerOptions}
      currentLocale={uiLocale}
      labels={languagePickerLabels}
      filterLocales={filterLanguagePickerLocales}
      suggestLocales={suggestLanguagePickerLocales}
      disabled={$isLocaleLoading}
      onselect={(code) => {
        void switchUiLocale(code);
      }}
      onclose={() => {
        void handleLanguageDialogClose();
      }}
    />
  {/snippet}

  <div class="page-switch-shell">
    <!-- Keep the live region mounted and empty so the prompt is announced when it appears. -->
    <div role="status" data-deployment-update-region>
      {#if showDeploymentUpdateNotice}
        <div class="content-page-shell gap-4 px-2 pb-4 sm:px-4">
          <SiteUpdateNotice
            alert={false}
            title={layoutTranslate("updates.deployment.title")}
            message={layoutTranslate("updates.deployment.message")}
            actionLabel={layoutTranslate("updates.deployment.reloadLabel")}
            actionIcon="mdi:reload"
            dismissLabel={layoutTranslate("updates.deployment.dismissLabel")}
            onRead={() => deploymentUpdate.reload()}
            onDismiss={() => deploymentUpdate.dismiss()}
          />
        </div>
      {/if}
    </div>
    {#if showSiteUpdateNotice && !homeRendersSiteUpdateNotice}
      <div class="content-page-shell gap-4 px-2 pb-4 sm:px-4">
        {@render siteUpdateNotice()}
      </div>
    {/if}
    {@render children()}
  </div>
</ViewerShell>

<OnboardingDialog
  open={isOnboardingDialogOpen}
  title={layoutTranslate("onboarding.title")}
  progressLabel={layoutTranslate("onboarding.progressLabel")}
  previousLabel={layoutTranslate("onboarding.previousLabel")}
  nextLabel={layoutTranslate("onboarding.nextLabel")}
  finishLabel={layoutTranslate("onboarding.finishLabel")}
  closeLabel={layoutTranslate("onboarding.closeLabel")}
  steps={onboardingSteps}
  onStepChange={prepareOnboardingStep}
  resolveTarget={resolveOnboardingTarget}
  onComplete={handleOnboardingDismiss}
  onClose={handleOnboardingDismiss}
/>

{#if showBackToTop}
  <button
    type="button"
    class="content-site-back-to-top fixed right-5 z-30 inline-flex size-12 items-center justify-center rounded-full bg-primary text-primary-content shadow-lg transition-[transform,opacity,box-shadow] duration-150 ease-out hover-lift hover:shadow-xl cursor-pointer"
    aria-label={backToTopLabel}
    title={backToTopLabel}
    onclick={scrollToTop}
  >
    <Icon icon="mdi:arrow-up" class="size-5" />
  </button>
{/if}
