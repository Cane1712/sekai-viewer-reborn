<script lang="ts">
  import "../app.css";
  import "#lib/icons/mdi.js";
  import { version as clientVersion } from "$app/env";
  import {
    PUBLIC_CF_WEB_ANALYTICS_TOKEN,
    PUBLIC_CLASSIC_SITE_BASE_URL,
    PUBLIC_SHARED_COOKIE_DOMAIN
  } from "$app/env/public";
  import { asset, resolve } from "$app/paths";
  import { beforeNavigate, goto, invalidate } from "$app/navigation";
  import { navigating, page, updated } from "$app/state";
  import Icon from "@iconify/svelte";
  import {
    setContentDisplaySettings,
    type ContentDisplaySettingsState
  } from "#lib/settings/content-display.js";

  import {
    getUiLocaleDirection,
    supportedUiLocales,
    uiLocaleNameByCode,
    type SupportedUiLocale
  } from "#lib/i18n/config.js";
  import { regionLabels, supportedRegions, type SupportedRegion } from "#lib/domain/regions.js";
  import { getRemoteAssetOrigin } from "#lib/assets/index.js";
  import { hydration } from "#lib/hydration.js";
  import { getCardListViewFromSearchParams, withCardListView } from "#lib/card-list-view.js";
  import {
    getPageQueryTarget,
    getRegionQueryHref,
    isRegionQueryRoute,
    parseRegionQuery,
    readRegionQuery
  } from "#lib/region-query.js";
  import MobileQuickNavigation from "#lib/components/MobileQuickNavigation.svelte";
  import OnboardingDialog from "#lib/components/OnboardingDialog.svelte";
  import OnboardingInvitation from "#lib/components/OnboardingInvitation.svelte";
  import SiteUpdateNotice from "#lib/components/SiteUpdateNotice.svelte";
  import {
    DateTimeFormatSettings,
    DEFAULT_THEME_NAME,
    GlobalNotificationBanner,
    LanguagePicker,
    LanguagePickerDialog,
    MOBILE_SETTINGS_PANEL_CLASS,
    SegmentedControl,
    SkinToggle,
    SETTINGS_ROWS_CLASS,
    SettingsRow,
    ThemeControls,
    themeModeIcons,
    themeNames,
    ThemeSwatch,
    trackPageLeave,
    ViewerShell,
    type GlobalNotice,
    type ResolvedTheme,
    type ThemeMode,
    type ThemeName
  } from "@platform/ui-shell";
  import { onMount, tick, type Snippet } from "svelte";
  import { onLateI18nMessages } from "@platform/i18n-runtime";
  import {
    createI18nTranslator,
    resolveStreamingMessages,
    requestI18nLocale,
    isLocaleLoading,
    setI18nLocale
  } from "#lib/i18n/runtime.js";
  import {
    activateUiLocale,
    resolveVisitorUiLocale,
    revealPendingUiText,
    UI_LOCALE_DEPENDENCY
  } from "#lib/i18n/client-locale.js";
  import {
    DEFAULT_REGION,
    DEFAULT_UI_LOCALE,
    normalizeRegion,
    normalizeUiLocale,
    PREFERRED_REGION_CHANGE_EVENT,
    PREFERRED_REGION_STORAGE_KEY,
    persistPreferredRegion,
    resolvePreferredRegion,
    migrateUiLocaleCookie,
    persistUiLocale,
    SIDEBAR_COLLAPSED_COOKIE_NAME
  } from "#lib/i18n/region.js";
  import {
    loadSharedTheme,
    readCookie,
    readDocumentCookie,
    saveSharedTheme
  } from "@platform/ui-shell/shared-settings";
  import { fetchGlobalNotices } from "@platform/ui-shell/global-notices";
  import {
    clearSidebarCollapsedRootAttribute,
    readDocumentSidebarCollapsed
  } from "@platform/ui-shell/sidebar-rail";
  import { loadCloudflareWebAnalytics } from "@platform/ui-shell/web-analytics";
  import {
    DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
    readDateTimeFormatPreferences,
    renewDateTimeFormatCookies,
    saveDateFormatPreference,
    saveTimeFormatPreference,
    setDateTimeFormatContext,
    type DateFormatPreference,
    type TimeFormatPreference
  } from "@platform/ui-shell/date-time-format";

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

  // The theme moved to the cookies shared by every site; these keys are only read to migrate.
  const LEGACY_THEME_STORAGE_KEYS = {
    name: "content_site_theme_name",
    mode: "content_site_theme_mode"
  };
  const CONTENT_DISPLAY_STORAGE_KEY = "content_site_content_display_settings";
  // Opens the asset host's connection before the first asset image (e.g. hero art) needs it.
  const remoteAssetOrigin = getRemoteAssetOrigin(page.url.origin);
  // On until this layout mounts: components rendered meanwhile are hydrating server markup.
  hydration.active = typeof window !== "undefined";
  const DESKTOP_SETTINGS_MENU_ID = "content-site-desktop-settings-menu";
  const DESKTOP_THEME_MENU_ID = "content-site-desktop-theme-menu";
  const LOCALE_MENU_ID = "content-site-locale-menu";
  const MOBILE_SETTINGS_MENU_ID = "content-site-mobile-settings-menu";
  const CONTENT_SITE_DRAWER_ID = "content-site-drawer";
  const ONBOARDING_INVITATION_DELAY_MS = 1500;
  const languagePickerOptions = supportedUiLocales.map((code) => ({
    code,
    name: uiLocaleNameByCode[code]
  }));
  let { data, children }: { data: LayoutData; children: Snippet } = $props();
  const getInitialMessages = (): Record<string, string> =>
    resolveStreamingMessages(data.i18nMessages, ["common"]);
  let currentLayoutMessages = $state<Record<string, string>>(getInitialMessages());
  const getInitialI18nText = (key: string): string =>
    createI18nTranslator(data.uiLocale, getInitialMessages())(key);
  let uiLocale = $derived<SupportedUiLocale>(normalizeUiLocale(data.uiLocale, DEFAULT_UI_LOCALE));
  // False until the visitor's locale is activated after mount: until then `uiLocale` is the
  // server's English, while the inline head script has already set the visitor's `lang`.
  let uiLocaleActivated = $state(false);
  const layoutTranslate = $derived(createI18nTranslator(uiLocale, currentLayoutMessages));
  // The server renders the default formats for every visitor; the saved ones are read from the
  // shared cookies once, on mount, and only the settings change them afterwards.
  let timeFormat = $state<TimeFormatPreference>(DEFAULT_DATE_TIME_FORMAT_PREFERENCES.timeFormat);
  let dateFormat = $state<DateFormatPreference>(DEFAULT_DATE_TIME_FORMAT_PREFERENCES.dateFormat);
  setDateTimeFormatContext({
    get timeFormat() {
      return timeFormat;
    },
    get dateFormat() {
      return dateFormat;
    }
  });
  let themeName = $state<ThemeName>(DEFAULT_THEME_NAME);
  let themeMode = $state<ThemeMode>("auto");
  // The saved region is read on mount; the server never reads it, so it renders the default.
  let preferredRegion = $state<SupportedRegion>(DEFAULT_REGION);
  // Expanded on the server; the saved state is read on mount, while the head script's root
  // mark keeps a collapsed rail at its width until then.
  let sidebarCollapsed = $state(false);
  // Loaded once per page load in the browser, so no page waits for the notices feed.
  let globalNotices = $state<readonly GlobalNotice[]>([]);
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
  let mobileLanguageButton: HTMLButtonElement | null = null;
  // The control that opened the language dialog; focus returns to it on close.
  let languageDialogOpener: HTMLElement | null = null;
  let desktopSettingsButton: HTMLButtonElement | null = null;
  let desktopThemeButton: HTMLButtonElement | null = null;
  let localeButton: HTMLButtonElement | null = null;
  let languageRowButton: HTMLElement | null = $state(null);
  let localeLoadingProgress = $state(0);
  let localeLoadingInterval: ReturnType<typeof setInterval> | null = null;
  let localeProgressResetTimeout: ReturnType<typeof setTimeout> | null = null;
  let translationRequestId = 0;
  let homeLabel = $state(getInitialI18nText("shared.shell.home"));
  let openSidebarLabel = $state(getInitialI18nText("shared.shell.openSidebar"));
  let closeSidebarLabel = $state(getInitialI18nText("shared.shell.closeSidebar"));
  let collapseSidebarLabel = $state(getInitialI18nText("shared.shell.collapseSidebar"));
  let expandSidebarLabel = $state(getInitialI18nText("shared.shell.expandSidebar"));
  let skipToMainLabel = $state(getInitialI18nText("shared.shell.skipToMain"));
  let navigationLoadingLabel = $state(getInitialI18nText("shared.shell.loadingPage"));
  const pageLeave = trackPageLeave(beforeNavigate);
  let sidebarLabel = $state(getInitialI18nText("shared.shell.navigation"));
  let libraryLabel = $state(getInitialI18nText("navigation.library"));
  let activitiesLabel = $state(getInitialI18nText("navigation.activities"));
  let progressionLabel = $state(getInitialI18nText("navigation.progression"));
  let projectLabel = $state(getInitialI18nText("navigation.project"));
  let moreSitesLabel = $state(getInitialI18nText("shared.shell.moreSites"));
  let storyReaderLabel = $state(getInitialI18nText("shared.shell.storyReader"));
  let live2dLabel = $state(getInitialI18nText("navigation.live2d"));
  let chibiLabel = $state(getInitialI18nText("navigation.chibi"));
  let eventTrackerLabel = $state(getInitialI18nText("shared.shell.eventTracker"));
  let musicRecommenderLabel = $state(getInitialI18nText("shared.shell.musicRecommender"));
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
    close: text("shared.action.close"),
    loading: text("detailLoading"),
    error: text("titlePreview.error"),
    retry: text("shared.action.retry"),
    rarity: text("shared.game.rarity"),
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
  let supportLabel = $state(getInitialI18nText("shared.shell.support"));
  let quickNavigationLabel = $state(getInitialI18nText("navigation.quickNavigation"));
  let settingsLabel = $state(getInitialI18nText("shared.settings.title"));
  let themeControlLabel = $state(getInitialI18nText("settings.appearance"));
  let themePaletteLabel = $state(getInitialI18nText("settings.theme"));
  let gameContentRegionLabel = $state(getInitialI18nText("settings.gameContentRegion"));
  let gameContentRegionHint = $state(getInitialI18nText("settings.gameContentRegionHint"));
  let interfaceLanguageLabel = $state(getInitialI18nText("shared.settings.interfaceLanguage"));
  let changeLanguageLabel = $state(getInitialI18nText("shared.settings.switchInterfaceLanguage"));
  let dialogCloseLabel = $state(getInitialI18nText("shared.action.close"));
  let contentDisplayLabel = $state(getInitialI18nText("settings.contentDisplay"));
  let showSpoilerContentLabel = $state(getInitialI18nText("settings.showSpoilerContent"));
  let mosaickedSpoilerContentLabel = $state(getInitialI18nText("settings.mosaickedSpoilerContent"));
  let lowMotionModeLabel = $state(getInitialI18nText("settings.lowMotionMode"));
  let ongoingFirstLabel = $state(getInitialI18nText("settings.ongoingFirst"));
  let backToTopLabel = $state(getInitialI18nText("backToTopLabel"));
  let loadingLanguagePackLabel = $state(getInitialI18nText("loadingLanguagePack"));
  let switchThemeAriaLabel = $state(getInitialI18nText("aria.switchTheme"));
  let switchUiLanguageCurrentLabel = $state(getInitialI18nText("aria.switchUiLanguageCurrent"));
  const themeNameLabelsFrom = (translate: (key: string) => string): Record<ThemeName, string> =>
    Object.fromEntries(
      themeNames.map((name) => [name, translate(`shared.theme.${name}`)])
    ) as Record<ThemeName, string>;
  let themeNameLabels = $state<Record<ThemeName, string>>(themeNameLabelsFrom(getInitialI18nText));
  let showBackToTop = $state(false);
  // Read once per page load: the curated notice never follows the tour in the same session.
  let onboardingSeenAtLoad = $state(false);
  let isOnboardingDialogOpen = $state(false);
  let showOnboardingInvitation = $state(false);
  // Also covers a dismissal that browser storage could not persist.
  let onboardingDismissed = $state(false);
  let invitationRegion: HTMLDivElement | null = null;
  let isRailLayout = $state(false);
  let isQuickNavigationLayout = $state(true);
  let seenSiteVersion = $state<string | null>(null);
  let backToTopAnimationFrame = 0;
  let contentDisplaySettings = $state<ContentDisplaySettingsState>({
    showSpoilerContent: false,
    mosaickedSpoilerContent: true,
    lowMotionMode: false,
    ongoingFirst: true
  });

  setContentDisplaySettings(contentDisplaySettings);
  // The settings come from localStorage on mount; until then the defaults are not the user's.
  let contentDisplaySettingsLoaded = $state(false);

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

    // A page whose region is in its `region` parameter (the home page) renders for that one.
    if (isRegionQueryRoute(page.route.id)) {
      return parseRegionQuery(page.url.searchParams) ?? preferredRegion;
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
      href: getRegionQueryHref(new URL("/", page.url.href), preferredRegion),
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
  // A first-time visitor sees one prompt at a time: the reload prompt also waits while the
  // getting-started invitation is pending or shown, until it is dismissed or the tour ends.
  const isOnboardingInvitationPending = $derived(!onboardingSeenAtLoad && !onboardingDismissed);
  const showDeploymentUpdateNotice = $derived(
    deploymentUpdate.visible && !isOnboardingDialogOpen && !isOnboardingInvitationPending
  );
  // The tour invitation wins: while it can still appear on this load (tour not seen),
  // the curated notice waits for a later visit, so the two never show together.
  const showSiteUpdateNotice = $derived(
    onboardingSeenAtLoad &&
      !isOnboardingDialogOpen &&
      seenSiteVersion !== siteVersion &&
      deploymentUpdate.deployedVersion === null
  );
  // The home page draws the curated notice under its own top row; only one place renders it.
  const homeRendersSiteUpdateNotice = $derived(isHomeRoute && !page.error);
  setHomeSiteUpdateNotice(() => (showSiteUpdateNotice ? siteUpdateNotice : null));
  const themeModeLabel = $derived(layoutTranslate(`shared.theme.${themeMode}`, themeMode));
  const resolvedThemeLabel = $derived(
    layoutTranslate(`shared.theme.${resolvedTheme}`, resolvedTheme)
  );
  const uiLocaleDisplayLabel = $derived(`${uiLocaleNameByCode[uiLocale]}(${uiLocale})`);
  const languagePickerLabels = $derived({ list: interfaceLanguageLabel });
  // The same five steps on every route; only targets and copy follow the layout.
  const onboardingSteps = $derived([
    {
      icon: "mdi:menu",
      target: "navigation",
      title: layoutTranslate("onboarding.steps.navigation.title"),
      description: layoutTranslate(
        isRailLayout
          ? "onboarding.steps.navigation.sidebarDescription"
          : isQuickNavigationLayout
            ? "onboarding.steps.navigation.bottomBarDescription"
            : "onboarding.steps.navigation.menuDescription"
      )
    },
    {
      icon: "mdi:earth",
      target: "region",
      title: layoutTranslate("onboarding.steps.region.title"),
      description: layoutTranslate("onboarding.steps.region.description")
    },
    {
      icon: "mdi:eye-outline",
      target: "content-display-spoiler",
      title: showSpoilerContentLabel,
      description: layoutTranslate("onboarding.steps.contentDisplay.showSpoilerContent.description")
    },
    {
      icon: "mdi:palette-outline",
      target: "appearance",
      title: layoutTranslate("onboarding.steps.appearance.title"),
      description: layoutTranslate("onboarding.steps.appearance.buttonsDescription")
    },
    {
      icon: "mdi:check",
      title: layoutTranslate("onboarding.steps.finish.title"),
      description: layoutTranslate("onboarding.steps.finish.description"),
      link: isHomeRoute
        ? undefined
        : { label: layoutTranslate("onboarding.steps.finish.homeLink"), href: resolve("/") }
    }
  ]);

  $effect(() => {
    const locale = uiLocale;
    if (!uiLocaleActivated) return;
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
    homeLabel = translate("shared.shell.home");
    openSidebarLabel = translate("shared.shell.openSidebar");
    closeSidebarLabel = translate("shared.shell.closeSidebar");
    collapseSidebarLabel = translate("shared.shell.collapseSidebar");
    expandSidebarLabel = translate("shared.shell.expandSidebar");
    skipToMainLabel = translate("shared.shell.skipToMain");
    navigationLoadingLabel = translate("shared.shell.loadingPage");
    sidebarLabel = translate("shared.shell.navigation");
    libraryLabel = translate("navigation.library");
    activitiesLabel = translate("navigation.activities");
    progressionLabel = translate("navigation.progression");
    projectLabel = translate("navigation.project");
    moreSitesLabel = translate("shared.shell.moreSites");
    storyReaderLabel = translate("shared.shell.storyReader");
    live2dLabel = translate("navigation.live2d");
    chibiLabel = translate("navigation.chibi");
    eventTrackerLabel = translate("shared.shell.eventTracker");
    musicRecommenderLabel = translate("shared.shell.musicRecommender");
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
    supportLabel = translate("shared.shell.support");
    quickNavigationLabel = translate("navigation.quickNavigation");
    settingsLabel = translate("shared.settings.title");
    themeControlLabel = translate("settings.appearance");
    themePaletteLabel = translate("settings.theme");
    gameContentRegionLabel = translate("settings.gameContentRegion");
    gameContentRegionHint = translate("settings.gameContentRegionHint");
    interfaceLanguageLabel = translate("shared.settings.interfaceLanguage");
    changeLanguageLabel = translate("shared.settings.switchInterfaceLanguage");
    dialogCloseLabel = translate("shared.action.close");
    contentDisplayLabel = translate("settings.contentDisplay");
    showSpoilerContentLabel = translate("settings.showSpoilerContent");
    mosaickedSpoilerContentLabel = translate("settings.mosaickedSpoilerContent");
    lowMotionModeLabel = translate("settings.lowMotionMode");
    ongoingFirstLabel = translate("settings.ongoingFirst");
    backToTopLabel = translate("backToTopLabel");
    loadingLanguagePackLabel = translate("loadingLanguagePack");
    switchThemeAriaLabel = translate("aria.switchTheme");
    switchUiLanguageCurrentLabel = translate("aria.switchUiLanguageCurrent");
    themeNameLabels = themeNameLabelsFrom(translate);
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
    saveSharedTheme(nextThemeName, nextThemeMode, PUBLIC_SHARED_COOKIE_DOMAIN);
    themeName = nextThemeName;
    resolvedTheme = nextResolvedTheme;
    themeMode = nextThemeMode;
  };

  const applyTimeFormat = (value: TimeFormatPreference): void => {
    timeFormat = value;
    saveTimeFormatPreference(value, PUBLIC_SHARED_COOKIE_DOMAIN);
  };
  const applyDateFormat = (value: DateFormatPreference): void => {
    dateFormat = value;
    saveDateFormatPreference(value, PUBLIC_SHARED_COOKIE_DOMAIN);
  };

  const handleSystemThemeChange = (): void => {
    if (themeMode === "auto") {
      const nextResolvedTheme = getSystemTheme();
      document.documentElement.classList.toggle("dark", nextResolvedTheme === "dark");
      resolvedTheme = nextResolvedTheme;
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

  // On a route with a `[region]` param or a `region` query (the home page), the settings region
  // control shows and switches the page's region.
  const pageRegionParam = $derived(
    page.params.region ??
      (isRegionQueryRoute(page.route.id) ? readRegionQuery(page.url.searchParams) : undefined)
  );
  // The destination's region while a switch loads, so the pressed button is marked at once.
  const shownRegionParam = $derived(navigating.to?.params?.region ?? pageRegionParam);
  const settingsActiveRegion = $derived(
    shownRegionParam === undefined
      ? preferredRegion
      : normalizeRegion(shownRegionParam, preferredRegion)
  );
  const regionOptions = supportedRegions.map((value) => ({ value, label: regionLabels[value] }));
  const themeControlLabels = $derived({
    ...themeNameLabels,
    auto: layoutTranslate("shared.theme.auto"),
    light: layoutTranslate("shared.theme.light"),
    dark: layoutTranslate("shared.theme.dark")
  });

  // SvelteKit 3 has no focus-only option: `reset: false` keeps focus on the pressed button in
  // the still-open settings menu (and the scroll), so scroll to the top as a navigation would.
  const navigateKeepingFocus = (href: string): void => {
    void goto(href, { reset: false }).then(
      () => window.scrollTo(0, 0),
      () => {}
    );
  };

  const selectSettingsRegion = (region: SupportedRegion): void => {
    setPreferredRegion(region);
    const routeId = page.route.id;
    if (!routeId || pageRegionParam === undefined || pageRegionParam === region) return;
    // The page's own region option (also used by the swipe gesture) knows how its region link
    // is built, for example which query params it keeps, so it wins when it is rendered.
    const option = document.querySelector<HTMLElement>(
      `[data-region-switcher] [data-region-option][data-region="${region}"]`
    );
    const href = option instanceof HTMLAnchorElement ? option.getAttribute("href") : null;
    if (href) {
      navigateKeepingFocus(href);
      return;
    }
    if (option) {
      option.click();
      return;
    }
    if (isRegionQueryRoute(routeId)) {
      navigateKeepingFocus(getRegionQueryHref(page.url, region));
      return;
    }
    // A list's page number does not carry over to another region.
    const search = new URLSearchParams(
      [...page.url.searchParams].filter(([name]) => name !== "page")
    ).toString();
    const query = search ? `?${search}` : "";
    // Assumes every region param is named `region`, no optional or rest segments, and only
    // numeric ids or slugs in the other params, which hold for every region route here.
    const route = [routeId, { ...page.params, region }] as Parameters<typeof resolve>;
    navigateKeepingFocus(`${resolve(...route)}${query}`);
  };

  const closeSettingsMenus = (): void => {
    isDesktopSettingsMenuOpen = false;
    isDesktopThemeMenuOpen = false;
    isMobileSettingsMenuOpen = false;
    isLocaleMenuOpen = false;
  };

  const openOnboarding = (): void => {
    closeSettingsMenus();
    showOnboardingInvitation = false;
    isOnboardingDialogOpen = true;
  };

  let onboardingPreparation = 0;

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

  const visibleOnboardingTargets = (
    targets: readonly (HTMLElement | null)[]
  ): readonly HTMLElement[] | null => {
    const visible = targets.filter(
      (target): target is HTMLElement => target !== null && isOnboardingTargetVisible(target)
    );
    return visible.length > 0 ? visible : null;
  };

  // Resolve shell targets by stable IDs and real controls; no translated labels or
  // DOM indexes are needed.
  const resolveOnboardingTarget = (target: string): HTMLElement | readonly HTMLElement[] | null => {
    if (target === "navigation") {
      const panelId = `${CONTENT_SITE_DRAWER_ID}-panel`;
      // The whole rail at xl; below it the menu button plus the bottom bar when shown.
      if (window.matchMedia("(min-width: 1280px)").matches) {
        return visibleOnboardingTargets([document.getElementById(panelId)]);
      }
      return visibleOnboardingTargets([
        document.querySelector<HTMLElement>(`header button[aria-controls="${panelId}"]`),
        document.querySelector<HTMLElement>('[data-onboarding-target="quick-navigation"]')
      ]);
    }
    if (target === "appearance") {
      return window.matchMedia("(max-width: 639px)").matches
        ? visibleOnboardingTargets([mobileLanguageButton, mobileSettingsButton])
        : visibleOnboardingTargets([desktopThemeButton, localeButton]);
    }

    return (
      [...document.querySelectorAll<HTMLElement>(`[data-onboarding-target="${target}"]`)].find(
        isOnboardingTargetVisible
      ) ?? null
    );
  };

  // The tour opens only the settings panel it points into; it never changes saved
  // preferences, opens the drawer, or navigates.
  const prepareOnboardingStep = async (stepIndex: number): Promise<void> => {
    if (!isOnboardingDialogOpen) return;
    const preparation = ++onboardingPreparation;
    const targetName = onboardingSteps[stepIndex]?.target;
    const rail = window.matchMedia("(min-width: 1280px)").matches;
    const mobile = window.matchMedia("(max-width: 639px)").matches;
    const needsSettingsPanel = targetName === "region" || targetName === "content-display-spoiler";

    isDesktopThemeMenuOpen = false;
    isLocaleMenuOpen = false;
    isMobileSettingsMenuOpen = needsSettingsPanel && mobile;
    isDesktopSettingsMenuOpen = needsSettingsPanel && !mobile;
    await tick();
    // The tour expands a collapsed rail: measure it after its width change settles.
    const panel = document.getElementById(`${CONTENT_SITE_DRAWER_ID}-panel`);
    if (targetName === "navigation" && rail && typeof panel?.getAnimations === "function") {
      await Promise.allSettled(panel.getAnimations().map((animation) => animation.finished));
    }
    if (!isOnboardingDialogOpen || preparation !== onboardingPreparation) return;

    if (needsSettingsPanel) {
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

  // The quick navigation bar covers the bottom of narrow screens; keep the coach above it.
  const getOnboardingBottomReserve = (): number => {
    const rect = document
      .querySelector<HTMLElement>('[data-onboarding-target="quick-navigation"]')
      ?.getBoundingClientRect();
    return rect && rect.height > 0 && rect.top < window.innerHeight
      ? window.innerHeight - rect.top
      : 0;
  };

  const getOnboardingFallbackFocus = (): HTMLElement | null =>
    window.matchMedia("(max-width: 639px)").matches ? mobileSettingsButton : desktopSettingsButton;

  const markCurrentSiteVersionSeen = (): void => {
    writeSeenSiteVersion(siteVersion);
    seenSiteVersion = siteVersion;
  };

  // Every way out (finish, skip, close, Escape, route change) marks the tour as seen.
  // OnboardingDialog restores focus after its close transition.
  const handleOnboardingDismiss = (): void => {
    writeOnboardingSeen();
    onboardingDismissed = true;
    showOnboardingInvitation = false;
    isOnboardingDialogOpen = false;
    onboardingPreparation += 1;
    closeSettingsMenus();
  };

  const dismissOnboardingInvitation = (): void => {
    const hadFocus = invitationRegion?.contains(document.activeElement) ?? false;
    writeOnboardingSeen();
    onboardingDismissed = true;
    showOnboardingInvitation = false;
    // The settings menu is where the tour can be replayed later.
    if (hadFocus) void tick().then(() => getOnboardingFallbackFocus()?.focus());
  };

  beforeNavigate(({ shallow, type }) => {
    if (shallow && type === "goto") return;
    // Leaving the page mid-tour ends it; the next page keeps its own scroll position.
    if (isOnboardingDialogOpen) handleOnboardingDismiss();
  });

  // Spoiler-aware pages read ?spoiler on the server, which cannot see the setting in
  // localStorage: a link into one carries spoiler=true while spoiler mode is on, so the
  // page loads once with the right data. Region-query pages (the home page) likewise read
  // ?region, which a link into one carries while the saved region is not the default.
  // beforeNavigate does not expose a goto's options, so a goto into such a page that relies
  // on replace, state or reset must add the parameters itself, or the re-issued navigation
  // runs with the defaults.
  beforeNavigate((navigation) => {
    const { to, type, shallow, willUnload } = navigation;
    if (!contentDisplaySettingsLoaded || shallow || willUnload) return;
    if ((type !== "link" && type !== "goto") || !to?.url) return;
    const target = getPageQueryTarget(to.url, to.route.id, {
      region: preferredRegion,
      spoiler: contentDisplaySettings.showSpoilerContent
    });
    if (!target) return;
    navigation.cancel();
    void goto(target);
  });

  // A page opened directly, reached through history, or showing when the setting changes
  // is brought in line by replacing its URL, which reruns its load. It waits for any
  // navigation in flight, so it never replaces the page the user is leaving.
  $effect(() => {
    if (!contentDisplaySettingsLoaded || navigating.to !== null) return;
    const target = getPageQueryTarget(page.url, page.route.id, {
      region: preferredRegion,
      spoiler: contentDisplaySettings.showSpoilerContent
    });
    if (!target) return;
    void goto(target, { replace: true, reset: false });
  });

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

  // Re-runs the root load (`+layout.ts`) for `locale`; it fetches that locale's dictionary.
  const applyUiLocale = async (locale: SupportedUiLocale): Promise<void> => {
    activateUiLocale(locale);
    uiLocale = locale;
    uiLocaleActivated = true;
    if (data.uiLocale !== locale) await invalidate(UI_LOCALE_DEPENDENCY);
  };

  // The server and the hydrating render use English; this switches to the visitor's
  // language and then shows the UI text the head script hid, also when loading failed.
  const activateVisitorUiLocale = async (): Promise<void> => {
    try {
      await applyUiLocale(resolveVisitorUiLocale());
      await tick();
    } catch (error: unknown) {
      console.error("content-site: failed to load the interface language", error);
    } finally {
      // Page translations settle in microtasks after the update; reveal before the next paint.
      requestAnimationFrame(revealPendingUiText);
    }
  };

  const setUiLocale = async (localeValue: string): Promise<void> => {
    const nextLocale = normalizeUiLocale(localeValue, DEFAULT_UI_LOCALE);
    if (nextLocale === uiLocale) {
      return;
    }

    persistUiLocale(nextLocale);
    await applyUiLocale(nextLocale);
  };

  // Reports a failed switch instead of rejecting into the event handler.
  const switchUiLocale = async (localeValue: string): Promise<void> => {
    try {
      await setUiLocale(localeValue);
    } catch (error: unknown) {
      console.error("content-site: failed to switch the interface language", error);
    }
  };

  const openLanguageDialog = (opener: HTMLElement | null): void => {
    languageDialogOpener = opener;
    isLanguageDialogModal = true;
    isLanguageDialogOpen = true;
  };

  // Safari does not focus a tapped button, so the dialog cannot restore focus by
  // itself. Prefer the control that opened the dialog (the header button or the
  // settings row); fall back to a visible settings trigger when it is gone or
  // hidden (for example after rotating past the sm breakpoint).
  const handleLanguageDialogClose = async (): Promise<void> => {
    isLanguageDialogModal = false;
    await tick();
    for (const trigger of [
      languageDialogOpener,
      languageRowButton,
      mobileSettingsButton,
      localeButton
    ]) {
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

  // A dictionary that missed the first-paint budget keeps downloading; once it arrives,
  // re-running the root load swaps the English for it, read from the cache.
  onMount(() =>
    onLateI18nMessages(() => {
      invalidate(UI_LOCALE_DEPENDENCY).catch((error: unknown) => {
        console.error("content-site: failed to show the late interface language", error);
      });
    })
  );

  onMount(() => {
    hydration.active = false;
    onboardingSeenAtLoad = readOnboardingSeen();
    seenSiteVersion = readSeenSiteVersion();
    // A brand-new visitor has nothing to be updated about: the version they first see
    // counts as seen, so only a later release shows the curated notice.
    if (!onboardingSeenAtLoad && seenSiteVersion === null) markCurrentSiteVersionSeen();

    systemThemeMediaQuery = window.matchMedia("(prefers-color-scheme: dark)");
    systemThemeMediaQuery.addEventListener("change", handleSystemThemeChange);
    migrateUiLocaleCookie();
    void activateVisitorUiLocale();
    loadCloudflareWebAnalytics(PUBLIC_CF_WEB_ANALYTICS_TOKEN);
    void fetchGlobalNotices("/api", fetch).then((notices) => {
      globalNotices = notices;
    });
    sidebarCollapsed = readDocumentSidebarCollapsed(SIDEBAR_COLLAPSED_COOKIE_NAME);
    clearSidebarCollapsedRootAttribute();
    ({ timeFormat, dateFormat } = readDateTimeFormatPreferences((name) =>
      readCookie(readDocumentCookie(), name)
    ));
    renewDateTimeFormatCookies(PUBLIC_SHARED_COOKIE_DOMAIN);
    const { name: preferredThemeName, mode: preferredThemeMode } = loadSharedTheme(
      LEGACY_THEME_STORAGE_KEYS,
      PUBLIC_SHARED_COOKIE_DOMAIN
    );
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
    contentDisplaySettingsLoaded = true;
    applyMotionPreference();
    persistContentDisplaySettings();
    updateBackToTopVisibility();
    window.addEventListener("scroll", updateBackToTopVisibility, { passive: true });

    const railQuery = window.matchMedia("(min-width: 1280px)");
    const wideQuery = window.matchMedia("(min-width: 64rem)");
    const syncLayoutQueries = (): void => {
      isRailLayout = railQuery.matches;
      isQuickNavigationLayout = !wideQuery.matches;
    };
    syncLayoutQueries();
    for (const query of [railQuery, wideQuery]) {
      query.addEventListener("change", syncLayoutQueries);
    }
    // A first visit gets a quiet invitation instead of a tour that blocks the page.
    const invitationTimer = onboardingSeenAtLoad
      ? undefined
      : setTimeout(() => {
          if (!onboardingDismissed && !isOnboardingDialogOpen) showOnboardingInvitation = true;
        }, ONBOARDING_INVITATION_DELAY_MS);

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
      clearTimeout(invitationTimer);
      onboardingPreparation += 1;
      for (const query of [railQuery, wideQuery]) {
        query.removeEventListener("change", syncLayoutQueries);
      }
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
  {#if remoteAssetOrigin}
    <link rel="preconnect" href={remoteAssetOrigin} />
  {/if}
</svelte:head>

<GlobalNotificationBanner
  notices={globalNotices}
  externalLinkLabel={layoutTranslate("shared.shell.opensInNewWindow")}
/>

{#if $isLocaleLoading || localeLoadingProgress > 0}
  <div class="pointer-events-none fixed inset-x-0 top-2 z-240 flex justify-center px-4">
    <div
      class="w-full max-w-xs rounded-lg border border-base-content/20 bg-base-100/92 px-3 py-2 shadow-lg backdrop-blur-md"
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
          class={`btn btn-sm min-h-11! rounded-lg border-base-content/15 px-3 ${settingsActiveRegion === regionOption ? "btn-primary" : "bg-base-100"}`}
          aria-pressed={settingsActiveRegion === regionOption}
          onclick={() => selectSettingsRegion(regionOption)}
        >
          <span>{regionLabels[regionOption]}</span>
        </button>
      {/each}
    </div>
    {#if pageRegionParam !== undefined}
      <p class="px-1 text-xs text-(--archive-text-muted)">{gameContentRegionHint}</p>
    {/if}
  </div>
{/snippet}

{#snippet contentDisplaySection()}
  <div class="flex flex-col gap-2">
    <span class="px-1 text-xs font-semibold opacity-70">
      {contentDisplayLabel}
    </span>
    <label
      data-onboarding-target="content-display-spoiler"
      class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-base-content/12 bg-base-100/65 px-3 py-2"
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
        class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-base-content/12 bg-base-100/65 px-3 py-2"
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
      class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-base-content/12 bg-base-100/65 px-3 py-2"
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
      class="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 rounded-lg border border-base-content/12 bg-base-100/65 px-3 py-2"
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

{#snippet contentDisplayToggleRow(
  label: string,
  checked: boolean,
  onchange: (event: Event) => void,
  onboardingTarget?: string
)}
  <SettingsRow as="label" {label} data-onboarding-target={onboardingTarget}>
    {#snippet control()}
      <input
        type="checkbox"
        class="toggle toggle-primary shrink-0"
        {checked}
        {onchange}
        aria-label={label}
      />
    {/snippet}
  </SettingsRow>
{/snippet}

{#snippet dateTimeFormatSection(layout: "stack" | "rows" = "stack")}
  <DateTimeFormatSettings
    {layout}
    locale={uiLocale}
    {timeFormat}
    {dateFormat}
    labels={{
      timeFormat: layoutTranslate("shared.settings.timeFormat"),
      dateFormat: layoutTranslate("shared.settings.dateFormat"),
      auto: layoutTranslate("shared.settings.formatAuto"),
      hour12: layoutTranslate("shared.settings.hour12"),
      hour24: layoutTranslate("shared.settings.hour24")
    }}
    onTimeFormatChange={applyTimeFormat}
    onDateFormatChange={applyDateFormat}
  />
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
  bind:sidebarCollapsed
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
  externalLinkLabel={layoutTranslate("shared.shell.opensInNewWindow")}
  showTitle={false}
>
  {#snippet bottomNavigation()}
    <MobileQuickNavigation items={quickNavigationItems} navigationLabel={quickNavigationLabel} />
  {/snippet}

  {#snippet navActions()}
    {#snippet skinToggle(className = "")}
      <SkinToggle
        classicBaseUrl={PUBLIC_CLASSIC_SITE_BASE_URL}
        location={page.url}
        labels={{
          group: layoutTranslate("shared.shell.skinLabel"),
          classic: layoutTranslate("shared.shell.skinClassic"),
          reborn: layoutTranslate("shared.shell.skinReborn")
        }}
        class={className}
      />
    {/snippet}
    <!-- Below sm the header has no room for it; the settings panel shows it instead. -->
    {#if PUBLIC_CLASSIC_SITE_BASE_URL?.trim()}{@render skinToggle("max-sm:hidden")}{/if}
    <div class="relative z-120 hidden items-center gap-2 sm:flex">
      <div
        class="dropdown dropdown-end"
        class:dropdown-open={isDesktopSettingsMenuOpen}
        bind:this={desktopSettingsMenu}
      >
        <button
          bind:this={desktopSettingsButton}
          type="button"
          class="btn btn-square btn-sm touch-target btn-outline border-base-content/20 bg-base-100/65 hover:bg-base-100"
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

            {@render dateTimeFormatSection()}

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
          type="button"
          class="btn btn-square btn-sm touch-target btn-outline border-base-content/20 bg-base-100/65 hover:bg-base-100"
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
            class="menu dropdown-content z-120 mt-3 min-w-max rounded-box border border-base-content/15 bg-(--archive-surface-overlay) p-1 shadow-md"
          >
            <li class="menu-title px-2 py-1 text-xs font-semibold opacity-60">
              {themePaletteLabel}
            </li>
            {#each themeNames as themeNameOption (themeNameOption)}
              <li>
                <button
                  type="button"
                  class={themeName === themeNameOption ? "menu-active font-semibold" : ""}
                  aria-pressed={themeName === themeNameOption}
                  onclick={() => {
                    applyTheme(themeNameOption, themeMode);
                    isDesktopThemeMenuOpen = false;
                  }}
                >
                  <ThemeSwatch name={themeNameOption} class="size-4" />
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
                  aria-pressed={themeMode === themeOption}
                  onclick={() => {
                    applyTheme(themeName, themeOption as ThemeMode);
                    isDesktopThemeMenuOpen = false;
                  }}
                >
                  <Icon
                    icon={themeModeIcons[themeOption as ThemeMode]}
                    class="size-4 opacity-80"
                    aria-hidden="true"
                  />
                  <span>{layoutTranslate(`shared.theme.${themeOption}`, themeOption)}</span>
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
          type="button"
          class="btn btn-square btn-sm touch-target btn-outline border-base-content/20 bg-base-100/65 hover:bg-base-100 disabled:opacity-75"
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
            class="dropdown-content z-120 mt-3 w-56 max-h-[calc(100dvh-6rem)] overflow-x-hidden overflow-y-auto rounded-box border border-base-content/15 bg-(--archive-surface-overlay) p-2 shadow-md"
          >
            <LanguagePicker
              options={languagePickerOptions}
              currentLocale={uiLocale}
              labels={languagePickerLabels}
              disabled={$isLocaleLoading}
              autofocus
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

    <div class="flex items-center gap-2 sm:hidden">
      <button
        bind:this={mobileLanguageButton}
        type="button"
        class="btn btn-square btn-sm size-11! min-h-11! btn-outline border-base-content/20 bg-base-100/65 hover:bg-base-100"
        aria-label={`${changeLanguageLabel}: ${uiLocaleNameByCode[uiLocale]}`}
        aria-haspopup="dialog"
        aria-expanded={isLanguageDialogOpen}
        aria-busy={$isLocaleLoading}
        title={`${changeLanguageLabel}: ${uiLocaleNameByCode[uiLocale]}`}
        onclick={() => {
          isMobileSettingsMenuOpen = false;
          openLanguageDialog(mobileLanguageButton);
        }}
      >
        <Icon icon="mdi:translate" class="size-5" aria-hidden="true" />
      </button>
      <div
        class="dropdown dropdown-end"
        class:dropdown-open={isMobileSettingsMenuOpen}
        bind:this={mobileSettingsMenu}
      >
        <button
          bind:this={mobileSettingsButton}
          type="button"
          class="btn btn-square btn-sm size-11! min-h-11! btn-outline border-base-content/20 bg-base-100/65 hover:bg-base-100"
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
            class={MOBILE_SETTINGS_PANEL_CLASS}
          >
            <div class={SETTINGS_ROWS_CLASS}>
              <div data-onboarding-target="region">
                <SettingsRow label={gameContentRegionLabel}>
                  {#snippet control(labelId)}
                    <SegmentedControl
                      options={regionOptions}
                      value={settingsActiveRegion}
                      labelledby={labelId}
                      onchange={selectSettingsRegion}
                    />
                  {/snippet}
                </SettingsRow>
                {#if pageRegionParam !== undefined}
                  <p class="px-1 pb-2 text-xs text-(--archive-text-muted)">
                    {gameContentRegionHint}
                  </p>
                {/if}
              </div>
              {@render contentDisplayToggleRow(
                showSpoilerContentLabel,
                contentDisplaySettings.showSpoilerContent,
                handleShowSpoilerContentChange,
                "content-display-spoiler"
              )}
              {#if contentDisplaySettings.showSpoilerContent}
                {@render contentDisplayToggleRow(
                  mosaickedSpoilerContentLabel,
                  contentDisplaySettings.mosaickedSpoilerContent,
                  handleMosaickedSpoilerContentChange
                )}
              {/if}
              {@render contentDisplayToggleRow(
                lowMotionModeLabel,
                contentDisplaySettings.lowMotionMode,
                handleLowMotionModeChange
              )}
              {@render contentDisplayToggleRow(
                ongoingFirstLabel,
                contentDisplaySettings.ongoingFirst,
                handleOngoingFirstChange
              )}
              <ThemeControls
                layout="rows"
                {themeName}
                {themeMode}
                paletteLabel={themePaletteLabel}
                modeLabel={themeControlLabel}
                labels={themeControlLabels}
                onThemeNameChange={(name) => applyTheme(name, themeMode)}
                onThemeModeChange={(mode) => applyTheme(themeName, mode)}
              />
              {@render dateTimeFormatSection("rows")}
              <div>
                <SettingsRow
                  as="button"
                  label={interfaceLanguageLabel}
                  icon="mdi:translate"
                  bind:element={languageRowButton}
                  aria-haspopup="dialog"
                  aria-expanded={isLanguageDialogOpen}
                  onclick={() => {
                    openLanguageDialog(languageRowButton);
                  }}
                >
                  {#snippet control()}
                    <span class="truncate" lang={uiLocale} dir="auto"
                      >{uiLocaleNameByCode[uiLocale]}</span
                    >
                  {/snippet}
                </SettingsRow>
                {#if $isLocaleLoading}
                  <span class="block px-1 pb-1 text-xs opacity-70">{loadingLanguagePackLabel}</span>
                {/if}
              </div>
              {#if PUBLIC_CLASSIC_SITE_BASE_URL?.trim()}
                <SettingsRow label={layoutTranslate("shared.shell.skinLabel")}>
                  {#snippet control()}{@render skinToggle()}{/snippet}
                </SettingsRow>
              {/if}
              <div class="py-1">
                <button
                  type="button"
                  class="btn btn-ghost min-h-11 w-full justify-start gap-2"
                  onclick={openOnboarding}
                >
                  <Icon
                    icon="mdi:book-open-page-variant-outline"
                    class="size-4"
                    aria-hidden="true"
                  />
                  {layoutTranslate("settings.openOnboarding")}
                </button>
              </div>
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
  progressLabel={layoutTranslate("onboarding.stepProgress")}
  previousLabel={layoutTranslate("onboarding.previousLabel")}
  nextLabel={layoutTranslate("onboarding.nextLabel")}
  finishLabel={layoutTranslate("onboarding.doneLabel")}
  closeLabel={layoutTranslate("onboarding.closeLabel")}
  spotlightLabel={layoutTranslate("onboarding.spotlightLabel")}
  skipLabel={layoutTranslate("onboarding.skipLabel")}
  steps={onboardingSteps}
  onStepChange={prepareOnboardingStep}
  resolveTarget={resolveOnboardingTarget}
  fallbackFocus={getOnboardingFallbackFocus}
  bottomReserve={getOnboardingBottomReserve}
  onComplete={handleOnboardingDismiss}
  onClose={handleOnboardingDismiss}
/>

<div bind:this={invitationRegion} data-onboarding-invitation-region>
  <OnboardingInvitation
    open={showOnboardingInvitation && !isOnboardingDialogOpen}
    title={layoutTranslate("onboarding.invitation.title")}
    message={layoutTranslate("onboarding.invitation.message")}
    startLabel={layoutTranslate("onboarding.invitation.startLabel")}
    laterLabel={layoutTranslate("onboarding.invitation.laterLabel")}
    closeLabel={layoutTranslate("onboarding.invitation.closeLabel")}
    onStart={openOnboarding}
    onDismiss={dismissOnboardingInvitation}
  />
</div>

{#if showBackToTop}
  <button
    type="button"
    class="content-site-back-to-top fixed right-5 z-30 inline-flex size-12 items-center justify-center rounded-full bg-primary text-primary-content shadow-lg duration-150 ease-out hover-lift hover:shadow-xl cursor-pointer"
    aria-label={backToTopLabel}
    title={backToTopLabel}
    onclick={scrollToTop}
  >
    <Icon icon="mdi:arrow-up" class="size-5" />
  </button>
{/if}
