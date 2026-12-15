<script lang="ts">
  import "../app.css";
  import "#lib/icons/mdi.js";
  import {
    PUBLIC_CF_WEB_ANALYTICS_TOKEN,
    PUBLIC_CLASSIC_SITE_BASE_URL,
    PUBLIC_SHARED_COOKIE_DOMAIN,
    PUBLIC_SUPPORT_PAGE_URL
  } from "$app/env/public";
  import { beforeNavigate, invalidate } from "$app/navigation";
  import { asset } from "$app/paths";
  import { navigating, page } from "$app/state";
  import Icon from "@iconify/svelte";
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
    themeModes,
    themeNames,
    ThemeSwatch,
    trackPageLeave,
    ViewerShell,
    type SidebarItem
  } from "@platform/ui-shell";
  import { loadCloudflareWebAnalytics } from "@platform/ui-shell/web-analytics";
  import {
    renewDateTimeFormatCookies,
    saveDateFormatPreference,
    saveTimeFormatPreference,
    setDateTimeFormatContext,
    type DateFormatPreference,
    type TimeFormatPreference
  } from "@platform/ui-shell/date-time-format";
  import { onMount, tick, type Snippet } from "svelte";
  import { createI18nTranslator, getLocalI18nMessages } from "#lib/i18n/runtime.js";
  import {
    activateUiLocale,
    onLateI18nMessages,
    revealPendingUiText
  } from "@platform/i18n-runtime";
  import { resolveVisitorUiLocale, UI_LOCALE_DEPENDENCY } from "#lib/i18n/client-locale.js";
  import {
    getUiLocaleDirection,
    supportedUiLocales,
    uiLocaleNameByCode
  } from "#lib/i18n/config.js";
  import {
    normalizeUiLocale,
    migrateUiLocaleCookie,
    persistUiLocale,
    SIDEBAR_COLLAPSED_COOKIE_NAME,
    type SupportedUiLocale
  } from "#lib/i18n/region.js";
  import type { LayoutData } from "./$types";
  import {
    applyDocumentTheme,
    loadTheme,
    saveTheme,
    type ResolvedTheme,
    type ThemeMode,
    type ThemeName
  } from "#lib/theme.js";
  import { getContentSiteHomeHref } from "#lib/content-site.js";
  import {
    regionLabels,
    isTrackerSupportedRegion,
    trackerSupportedRegions,
    type TrackerSupportedRegion
  } from "#lib/regions.js";

  let { data, children }: { data: LayoutData; children: Snippet } = $props();
  const supportPageUrl = PUBLIC_SUPPORT_PAGE_URL?.trim();
  const contentSiteHref = getContentSiteHomeHref();
  const pageLeave = trackPageLeave(beforeNavigate);
  const fallbackMessages = getLocalI18nMessages(["common", "tracker", "music-recommender"]);
  let messages = $state(fallbackMessages);
  // Read from the shared cookies on the server, so the first render already uses them. Read
  // once: the server layout load does not run again on navigation, so a later `data` object
  // still carries the page-load value and must not overwrite the visitor's choice.
  const getInitialDateTimeFormat = () => data.dateTimeFormat;
  let timeFormat = $state<TimeFormatPreference>(getInitialDateTimeFormat().timeFormat);
  let dateFormat = $state<DateFormatPreference>(getInitialDateTimeFormat().dateFormat);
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
  let isDesktopSettingsMenuOpen = $state(false);
  let isDesktopThemeMenuOpen = $state(false);
  let isDesktopLanguageMenuOpen = $state(false);
  let isLanguageDialogOpen = $state(false);
  // True from opening the language dialog until its native `close` event, which
  // arrives only after the click that chose a language has finished propagating.
  let isLanguageDialogModal = false;
  let isApplyingUiLocale = $state(false);
  let isMobileSettingsMenuOpen = $state(false);
  let uiLocale = $derived<SupportedUiLocale>(data.uiLocale);
  // False until the visitor's locale is activated after mount: until then `uiLocale` is the
  // server's English, while the inline head script has already set the visitor's `lang`.
  let uiLocaleActivated = $state(false);
  const translate = $derived(createI18nTranslator(uiLocale, messages));
  const activeRegion = $derived.by<TrackerSupportedRegion>(() => {
    const [, route, region] = page.url.pathname.split("/");
    const defaultRegion = data.preferredTrackerRegion ?? "jp";
    if (route !== "tracker") return defaultRegion;
    return isTrackerSupportedRegion(region) ? region : defaultRegion;
  });
  const trackerRegionHref = (region: TrackerSupportedRegion): string => {
    const search = page.url.search;
    return page.url.pathname.startsWith("/tracker/")
      ? `/tracker/${region}${search}`
      : `/tracker/${region}`;
  };
  const DESKTOP_SETTINGS_MENU_ID = "tools-site-desktop-settings-menu";
  const DESKTOP_THEME_MENU_ID = "tools-site-desktop-theme-menu";
  const DESKTOP_LANGUAGE_MENU_ID = "tools-site-desktop-language-menu";
  const MOBILE_SETTINGS_MENU_ID = "tools-site-mobile-settings-menu";
  let mobileSettingsMenu: HTMLDivElement | null = null;
  let desktopSettingsMenu: HTMLDivElement | null = null;
  let desktopThemeMenu: HTMLDivElement | null = null;
  let desktopLanguageMenu: HTMLDivElement | null = null;
  let mobileSettingsButton: HTMLButtonElement | null = null;
  let languageRowButton: HTMLElement | null = $state(null);
  let mobileLanguageButton: HTMLButtonElement | null = null;
  // The control that opened the language dialog; focus returns to it on close.
  let languageDialogOpener: HTMLElement | null = null;
  let desktopSettingsButton: HTMLButtonElement | null = null;
  let desktopThemeButton: HTMLButtonElement | null = null;
  let desktopLanguageButton: HTMLButtonElement | null = null;
  const themeControlLabels = $derived(
    Object.fromEntries(
      [...themeNames, ...themeModes].map((key) => [key, translate(`shared.theme.${key}`)])
    ) as Record<ThemeName | ThemeMode, string>
  );
  const closeOpenMenus = (focusTrigger = false): boolean => {
    if (isMobileSettingsMenuOpen) {
      isMobileSettingsMenuOpen = false;
      if (focusTrigger) mobileSettingsButton?.focus();
      return true;
    }
    if (isDesktopSettingsMenuOpen) {
      isDesktopSettingsMenuOpen = false;
      if (focusTrigger) desktopSettingsButton?.focus();
      return true;
    }
    if (isDesktopThemeMenuOpen) {
      isDesktopThemeMenuOpen = false;
      if (focusTrigger) desktopThemeButton?.focus();
      return true;
    }
    if (isDesktopLanguageMenuOpen) {
      isDesktopLanguageMenuOpen = false;
      if (focusTrigger) desktopLanguageButton?.focus();
      return true;
    }
    return false;
  };
  const closeIfClickedOutside = (
    element: HTMLElement | null,
    target: EventTarget | null,
    close: () => void
  ): void => {
    if (!(target instanceof Node) || !element?.contains(target)) close();
  };
  const sidebarItems: SidebarItem[] = $derived([
    {
      label: translate("shared.shell.home"),
      href: "/",
      icon: "mdi:home-variant-outline",
      active: page.url.pathname === "/"
    },
    { type: "section", label: translate("navigation.liveData") },
    {
      label: translate("shared.shell.eventTracker"),
      href: "/tracker/jp",
      icon: "mdi:chart-line",
      active: page.url.pathname.startsWith("/tracker/")
    },
    {
      label: translate("shared.shell.musicRecommender"),
      href: "/music-recommender",
      icon: "mdi:playlist-music-outline",
      active: page.url.pathname === "/music-recommender"
    },
    ...(contentSiteHref
      ? [
          { type: "section" as const, label: translate("shared.shell.moreSites") },
          {
            label: translate("shared.shell.contentSite"),
            href: contentSiteHref,
            icon: "mdi:database-outline",
            external: true
          }
        ]
      : []),
    ...(supportPageUrl
      ? [
          {
            label: translate("shared.shell.support"),
            href: supportPageUrl,
            icon: "mdi:hand-heart"
          }
        ]
      : [])
  ]);

  const systemTheme = (): ResolvedTheme =>
    window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  const applyTheme = (nextName: ThemeName, nextMode: ThemeMode): void => {
    applyDocumentTheme(document.documentElement, nextName, nextMode, systemTheme());
    saveTheme(nextName, nextMode);
    themeName = nextName;
    themeMode = nextMode;
  };
  const applyTimeFormat = (value: TimeFormatPreference): void => {
    timeFormat = value;
    saveTimeFormatPreference(value, PUBLIC_SHARED_COOKIE_DOMAIN);
  };
  const applyDateFormat = (value: DateFormatPreference): void => {
    dateFormat = value;
    saveDateFormatPreference(value, PUBLIC_SHARED_COOKIE_DOMAIN);
  };

  // Re-runs the root load (`+layout.ts`) for `locale`; it fetches that locale's dictionary.
  const showUiLocale = async (locale: SupportedUiLocale): Promise<void> => {
    activateUiLocale(locale);
    uiLocale = locale;
    uiLocaleActivated = true;
    if (data.uiLocale !== locale) await invalidate(UI_LOCALE_DEPENDENCY);
  };

  // The server and the hydrating render use English; this switches to the visitor's
  // language and then shows the UI text the head script hid, also when loading failed.
  const activateVisitorUiLocale = async (): Promise<void> => {
    try {
      await showUiLocale(resolveVisitorUiLocale());
      await tick();
    } catch (error: unknown) {
      console.error("tools-site: failed to load the interface language", error);
    } finally {
      // Page translations settle in microtasks after the update; reveal before the next paint.
      requestAnimationFrame(revealPendingUiText);
    }
  };

  // Saves the selected locale in the shared cookie and reloads only the UI text.
  const applyUiLocale = async (localeValue: SupportedUiLocale): Promise<void> => {
    const nextLocale = normalizeUiLocale(localeValue);
    if (nextLocale === uiLocale) return;
    persistUiLocale(nextLocale);
    await showUiLocale(nextLocale);
  };

  // Reports a failed switch instead of rejecting into the event handler.
  const switchUiLocale = async (locale: string): Promise<void> => {
    isApplyingUiLocale = true;
    try {
      await applyUiLocale(normalizeUiLocale(locale));
    } catch (error: unknown) {
      console.error("tools-site: failed to switch the interface language", error);
    } finally {
      isApplyingUiLocale = false;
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
      desktopLanguageButton
    ]) {
      if (!trigger?.isConnected) continue;
      trigger.focus();
      if (document.activeElement === trigger) return;
    }
  };

  const languagePickerOptions = supportedUiLocales.map((code) => ({
    code,
    name: uiLocaleNameByCode[code]
  }));
  const languagePickerProps = $derived({
    options: languagePickerOptions,
    currentLocale: uiLocale,
    labels: { list: translate("shared.settings.interfaceLanguage") },
    disabled: isApplyingUiLocale
  });

  // A dictionary that missed the first-paint budget keeps downloading; once it arrives,
  // re-running the root load swaps the English for it, read from the cache.
  onMount(() =>
    onLateI18nMessages(() => {
      invalidate(UI_LOCALE_DEPENDENCY).catch((error: unknown) => {
        console.error("tools-site: failed to show the late interface language", error);
      });
    })
  );

  onMount(() => {
    migrateUiLocaleCookie();
    void activateVisitorUiLocale();
    loadCloudflareWebAnalytics(PUBLIC_CF_WEB_ANALYTICS_TOKEN);
    renewDateTimeFormatCookies(PUBLIC_SHARED_COOKIE_DOMAIN);
    ({ name: themeName, mode: themeMode } = loadTheme());
    applyDocumentTheme(document.documentElement, themeName, themeMode, systemTheme());
    const colorScheme = window.matchMedia("(prefers-color-scheme: dark)");
    const handleSystemThemeChange = (): void => {
      if (themeMode === "auto")
        applyDocumentTheme(document.documentElement, themeName, themeMode, systemTheme());
    };
    colorScheme.addEventListener("change", handleSystemThemeChange);
    const handleDocumentClick = (event: MouseEvent): void => {
      // The language dialog is modal; its clicks and Escape belong to it.
      if (isLanguageDialogModal) return;
      // A click that removed its own target (a language option closing the
      // dialog) says nothing about being outside a menu.
      if (!(event.target instanceof Node) || !event.target.isConnected) return;
      if (isMobileSettingsMenuOpen)
        closeIfClickedOutside(mobileSettingsMenu, event.target, () => {
          isMobileSettingsMenuOpen = false;
        });
      if (isDesktopSettingsMenuOpen)
        closeIfClickedOutside(desktopSettingsMenu, event.target, () => {
          isDesktopSettingsMenuOpen = false;
        });
      if (isDesktopThemeMenuOpen)
        closeIfClickedOutside(desktopThemeMenu, event.target, () => {
          isDesktopThemeMenuOpen = false;
        });
      if (isDesktopLanguageMenuOpen)
        closeIfClickedOutside(desktopLanguageMenu, event.target, () => {
          isDesktopLanguageMenuOpen = false;
        });
    };
    const handleDocumentKeydown = (event: KeyboardEvent): void => {
      if (!isLanguageDialogModal && event.key === "Escape" && closeOpenMenus(true)) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    document.addEventListener("click", handleDocumentClick);
    document.addEventListener("keydown", handleDocumentKeydown);
    return () => {
      colorScheme.removeEventListener("change", handleSystemThemeChange);
      document.removeEventListener("click", handleDocumentClick);
      document.removeEventListener("keydown", handleDocumentKeydown);
    };
  });

  $effect(() => {
    const locale = uiLocale;
    if (!uiLocaleActivated) return;
    document.documentElement.lang = locale;
    document.documentElement.dir = getUiLocaleDirection(locale);
  });

  $effect(() => {
    void Promise.resolve(data.i18nMessages).then((next) => {
      messages = { ...fallbackMessages, ...next };
    });
  });
</script>

<svelte:head>
  <title>Sekai Tools</title>

  <link rel="icon" href={asset("favicon.svg")} type="image/svg+xml" />
</svelte:head>

<GlobalNotificationBanner
  notices={data.globalNotices}
  externalLinkLabel={translate("shared.shell.opensInNewWindow")}
/>

<ViewerShell
  drawerId="tools-site-drawer"
  navTitle={translate("shell.title")}
  navBadge={translate("shell.badge")}
  siteVersion={data.siteVersion}
  skipToMainLabel={translate("shared.shell.skipToMain")}
  openSidebarLabel={translate("shared.shell.openSidebar")}
  closeSidebarLabel={translate("shared.shell.closeSidebar")}
  collapseSidebarLabel={translate("shared.shell.collapseSidebar")}
  expandSidebarLabel={translate("shared.shell.expandSidebar")}
  sidebarLabel={translate("shared.shell.navigation")}
  navigationLoadingLabel={translate("shared.shell.loadingPage")}
  externalLinkLabel={translate("shared.shell.opensInNewWindow")}
  navigating={navigating.to !== null || pageLeave.leaving}
  {sidebarItems}
  desktopRailOpen={true}
  sidebarCollapsed={data.sidebarCollapsed}
  sidebarCollapsedCookieName={SIDEBAR_COLLAPSED_COOKIE_NAME}
  showTitle={false}
>
  {#snippet navActions()}
    {#snippet skinToggle(className = "")}
      <SkinToggle
        classicBaseUrl={PUBLIC_CLASSIC_SITE_BASE_URL}
        location={page.url}
        labels={{
          group: translate("shared.shell.skinLabel"),
          classic: translate("shared.shell.skinClassic"),
          reborn: translate("shared.shell.skinReborn")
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
          aria-label={translate("shared.settings.title")}
          aria-haspopup="dialog"
          aria-expanded={isDesktopSettingsMenuOpen}
          aria-controls={DESKTOP_SETTINGS_MENU_ID}
          title={translate("shared.settings.title")}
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
            aria-label={translate("shared.settings.title")}
            class="dropdown-content z-120 mt-3 w-max max-w-[calc(100vw-2rem)] overflow-hidden rounded-box border border-base-content/15 bg-(--archive-surface-overlay) p-3 shadow-md"
          >
            {@render regionSelector()}
            <div class="my-3 h-px bg-base-content/12"></div>
            {@render dateTimeFormatSelector()}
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
          aria-label={translate("shared.theme.palette")}
          aria-haspopup="dialog"
          aria-expanded={isDesktopThemeMenuOpen}
          aria-controls={DESKTOP_THEME_MENU_ID}
          title={translate("shared.theme.palette")}
          onclick={() => {
            isDesktopThemeMenuOpen = !isDesktopThemeMenuOpen;
          }}
        >
          <Icon icon="mdi:palette-outline" class="size-4" aria-hidden="true" />
        </button>
        {#if isDesktopThemeMenuOpen}
          <div
            id={DESKTOP_THEME_MENU_ID}
            role="dialog"
            aria-label={translate("shared.theme.palette")}
            class="dropdown-content z-120 mt-3 w-max max-w-[calc(100vw-2rem)] rounded-box border border-base-content/15 bg-(--archive-surface-overlay) p-2 shadow-md"
          >
            {@render themeSelector(() => {
              isDesktopThemeMenuOpen = false;
            })}
          </div>
        {/if}
      </div>
      <div
        class="dropdown dropdown-end"
        class:dropdown-open={isDesktopLanguageMenuOpen}
        bind:this={desktopLanguageMenu}
      >
        <button
          bind:this={desktopLanguageButton}
          type="button"
          class="btn btn-square btn-sm touch-target btn-outline border-base-content/20 bg-base-100/65 hover:bg-base-100"
          aria-label={`${translate("shared.settings.switchInterfaceLanguage")}: ${uiLocaleNameByCode[uiLocale]}`}
          aria-haspopup="dialog"
          aria-expanded={isDesktopLanguageMenuOpen}
          aria-controls={DESKTOP_LANGUAGE_MENU_ID}
          title={`${translate("shared.settings.switchInterfaceLanguage")}: ${uiLocaleNameByCode[uiLocale]}`}
          onclick={() => {
            isDesktopLanguageMenuOpen = !isDesktopLanguageMenuOpen;
          }}
        >
          <Icon icon="mdi:translate" class="size-4" aria-hidden="true" />
        </button>
        {#if isDesktopLanguageMenuOpen}
          <div
            id={DESKTOP_LANGUAGE_MENU_ID}
            role="dialog"
            aria-label={translate("shared.settings.interfaceLanguage")}
            class="dropdown-content z-120 mt-3 w-56 max-h-[calc(100dvh-6rem)] overflow-x-hidden overflow-y-auto rounded-box border border-base-content/15 bg-(--archive-surface-overlay) p-2 shadow-md"
          >
            <LanguagePicker
              {...languagePickerProps}
              autofocus={true}
              onselect={(locale) => {
                void switchUiLocale(locale).finally(() => {
                  isDesktopLanguageMenuOpen = false;
                  desktopLanguageButton?.focus();
                });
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
        aria-label={`${translate("shared.settings.switchInterfaceLanguage")}: ${uiLocaleNameByCode[uiLocale]}`}
        aria-haspopup="dialog"
        aria-expanded={isLanguageDialogOpen}
        title={`${translate("shared.settings.switchInterfaceLanguage")}: ${uiLocaleNameByCode[uiLocale]}`}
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
          aria-label={translate("shared.settings.title")}
          aria-haspopup="dialog"
          aria-expanded={isMobileSettingsMenuOpen}
          aria-controls={MOBILE_SETTINGS_MENU_ID}
          title={translate("shared.settings.title")}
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
            aria-label={translate("shared.settings.title")}
            class={MOBILE_SETTINGS_PANEL_CLASS}
          >
            <div class={SETTINGS_ROWS_CLASS}>
              <SettingsRow label={translate("settings.region")}>
                {#snippet control(labelId)}
                  <SegmentedControl
                    options={trackerSupportedRegions.map((value) => ({
                      value,
                      label: regionLabels[value],
                      href: trackerRegionHref(value)
                    }))}
                    value={activeRegion}
                    labelledby={labelId}
                  />
                {/snippet}
              </SettingsRow>
              <ThemeControls
                layout="rows"
                {themeName}
                {themeMode}
                paletteLabel={translate("shared.theme.palette")}
                modeLabel={translate("shared.theme.mode")}
                labels={themeControlLabels}
                onThemeNameChange={(name) => applyTheme(name, themeMode)}
                onThemeModeChange={(mode) => applyTheme(themeName, mode)}
              />
              {@render dateTimeFormatSelector("rows")}
              <SettingsRow
                as="button"
                label={translate("shared.settings.interfaceLanguage")}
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
              {#if PUBLIC_CLASSIC_SITE_BASE_URL?.trim()}
                <SettingsRow label={translate("shared.shell.skinLabel")}>
                  {#snippet control()}{@render skinToggle()}{/snippet}
                </SettingsRow>
              {/if}
            </div>
          </div>
        {/if}
      </div>
    </div>
    <!-- Outside the sm:hidden subtree, so the open modal stays visible past the breakpoint. -->
    <LanguagePickerDialog
      bind:open={isLanguageDialogOpen}
      title={translate("shared.settings.interfaceLanguage")}
      closeLabel={translate("shared.action.close")}
      {...languagePickerProps}
      onselect={(locale) => {
        void switchUiLocale(locale);
      }}
      onclose={() => {
        void handleLanguageDialogClose();
      }}
    />
  {/snippet}
  <div class="page-switch-shell">
    {@render children()}
  </div>
</ViewerShell>

{#snippet regionSelector()}
  <div class="flex flex-col gap-2">
    <span class="px-1 text-xs font-semibold opacity-70">{translate("settings.region")}</span>
    <div class="flex flex-wrap gap-1">
      {#each trackerSupportedRegions as region (region)}
        <a
          href={trackerRegionHref(region)}
          class={`btn btn-sm min-h-11! rounded-lg border-base-content/15 px-3 ${region === activeRegion ? "btn-primary" : "bg-base-100"}`}
          aria-current={region === activeRegion ? "page" : undefined}
        >
          {regionLabels[region]}
        </a>
      {/each}
    </div>
  </div>
{/snippet}

{#snippet dateTimeFormatSelector(layout: "stack" | "rows" = "stack")}
  <DateTimeFormatSettings
    {layout}
    locale={uiLocale}
    {timeFormat}
    {dateFormat}
    labels={{
      timeFormat: translate("shared.settings.timeFormat"),
      dateFormat: translate("shared.settings.dateFormat"),
      auto: translate("shared.settings.formatAuto"),
      hour12: translate("shared.settings.hour12"),
      hour24: translate("shared.settings.hour24")
    }}
    onTimeFormatChange={applyTimeFormat}
    onDateFormatChange={applyDateFormat}
  />
{/snippet}

{#snippet themeSelector(close: () => void)}
  <div class="flex flex-col gap-1">
    <span class="px-1 text-xs font-semibold opacity-70">{translate("shared.theme.palette")}</span>
    <ul class="menu w-full p-0">
      {#each themeNames as option (option)}
        <li>
          <button
            type="button"
            class={themeName === option ? "menu-active font-semibold" : ""}
            aria-pressed={themeName === option}
            onclick={() => {
              applyTheme(option, themeMode);
              close();
            }}
            ><ThemeSwatch name={option} class="size-3" />{translate(
              `shared.theme.${option}`
            )}{#if themeName === option}<Icon
                icon="mdi:check"
                class="size-4 opacity-80"
                aria-hidden="true"
              />{/if}</button
          >
        </li>
      {/each}
    </ul>
    <div class="my-2 h-px bg-base-content/12"></div>
    <span class="px-1 text-xs font-semibold opacity-70">{translate("shared.theme.mode")}</span>
    <ul class="menu w-full p-0">
      {#each themeModes as option (option)}
        <li>
          <button
            type="button"
            class={themeMode === option ? "menu-active font-semibold" : ""}
            aria-pressed={themeMode === option}
            onclick={() => {
              applyTheme(themeName, option);
              close();
            }}
            ><Icon
              icon={themeModeIcons[option]}
              class="size-4 opacity-80"
              aria-hidden="true"
            /><span>{translate(`shared.theme.${option}`)}</span>{#if themeMode === option}<Icon
                icon="mdi:check"
                class="size-4 opacity-80"
                aria-hidden="true"
              />{/if}</button
          >
        </li>
      {/each}
    </ul>
  </div>
{/snippet}

<style>
  .page-switch-shell {
    position: relative;
  }
</style>
