<!-- The server renders the shell the same for every visitor in English; on mount it applies the
     saved settings and activates the visitor's language. -->
<script lang="ts">
  import "../../app.css";
  import "#classic/icons/mdi.js";
  import "@platform/ui-shell/i18n-pending.css";
  import {
    PUBLIC_CF_WEB_ANALYTICS_TOKEN,
    PUBLIC_CONTENT_SITE_BASE_URL,
    PUBLIC_MEDIA_LAB_SITE_BASE_URL,
    PUBLIC_REBORN_SITE_BASE_URL,
    PUBLIC_SHARED_COOKIE_DOMAIN
  } from "$app/env/public";
  import { afterNavigate, beforeNavigate, goto, invalidate, invalidateAll } from "$app/navigation";
  import { navigating, page } from "$app/state";
  import { onMount, tick, type Snippet } from "svelte";
  import { GlobalNotificationBanner, trackPageLeave, type GlobalNotice } from "@platform/ui-shell";
  import { loadCloudflareWebAnalytics } from "@platform/ui-shell/web-analytics";
  import { revealPendingUiText } from "@platform/i18n-runtime";
  import {
    ClassicShell,
    SkinToggle,
    buildClassicNav,
    clearDrawerRailRootAttribute,
    readDocumentShellState,
    type ClassicNavSectionId
  } from "@platform/ui-classic";
  import { SIDEBAR_COLLAPSED_COOKIE_NAME } from "#lib/i18n/region.js";
  import { isSupportedRegion, normalizeRegion, type SupportedRegion } from "#lib/regions.js";
  import {
    activateClassicLocale,
    CLASSIC_UI_LOCALE_DEPENDENCY,
    getActivatedClassicLocale
  } from "#classic/i18n/runtime.js";
  import { setClassicText } from "#classic/i18n/text.svelte.js";
  import { resolveVisitorClassicLocale } from "#classic/i18n/visitor.js";
  import type { ClassicLocale } from "#classic/i18n/locales.js";
  import { base, buildRebornHref, crossSiteHref, stripBase } from "#classic/paths.js";
  import { rebornPageRoutes } from "#classic/reborn-routes.js";
  import { getRegionChangeTarget, getSavedRegionTarget } from "#classic/region-query.js";
  import {
    ClassicSettings,
    setClassicSettings
  } from "#classic/settings/classic-settings.svelte.js";
  import { addToolsHome } from "#classic/tools-nav.js";
  import LinkPreviewHead from "#classic/components/LinkPreviewHead.svelte";
  import type { LayoutData } from "./$types";

  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  const text = setClassicText(() => data);
  const t = $derived(text.t);

  const settings = setClassicSettings(
    new ClassicSettings({ cookieDomain: PUBLIC_SHARED_COOKIE_DOMAIN })
  );

  // Re-runs the root load (`+layout.ts`), which fetches the language's dictionary.
  const applyUiLocale = async (locale: ClassicLocale): Promise<void> => {
    activateClassicLocale(locale);
    settings.uiLocale = locale;
    if (data.uiLocale !== locale) await invalidate(CLASSIC_UI_LOCALE_DEPENDENCY);
  };

  // The layout stays left-to-right in every language (app.html sets `dir`).
  $effect(() => {
    document.documentElement.lang = data.uiLocale;
  });

  const pageLeave = trackPageLeave(beforeNavigate);
  const pathname = $derived(stripBase(page.url.pathname));
  const trimBaseUrl = (value: string | undefined): string =>
    value?.trim().replace(/\/+$/, "") ?? "";

  // The tracker shows its own region's links; elsewhere the page's `?region=`, then the saved
  // region.
  const navRegion = $derived.by<SupportedRegion>(() => {
    const param =
      (page.params as { region?: string }).region ?? page.url.searchParams.get("region");
    return param !== null && param !== undefined && isSupportedRegion(param)
      ? param
      : settings.preferredRegion;
  });

  const nav = $derived(
    addToolsHome(
      buildClassicNav({
        t,
        region: navRegion,
        // Unset bases fall back to root-relative paths, which a single-host proxy routes.
        contentBaseUrl: trimBaseUrl(PUBLIC_CONTENT_SITE_BASE_URL),
        // This build's own links are built under its base path; `currentUrl` is read without
        // it, as the nav model compares root-relative paths.
        toolsBaseUrl: base,
        mediaLabBaseUrl: trimBaseUrl(PUBLIC_MEDIA_LAB_SITE_BASE_URL),
        currentUrl: { pathname, searchParams: page.url.searchParams },
        currentApp: "tools"
      }),
      { pathname, toolsBase: base, label: t("home.title") }
    )
  );

  const shellLabels = $derived({
    title: t("shell.title"),
    drawerTitle: t("shared.nav.drawerTitle"),
    back: t("shared.shell.back"),
    settings: t("shared.settings.title"),
    more: t("shared.shell.moreActions"),
    openDrawer: t("shared.shell.openSidebar"),
    closeDrawer: t("shared.shell.closeSidebar"),
    navigation: t("shared.shell.navigation"),
    skipToMain: t("shared.shell.skipToMain"),
    loadingPage: t("shared.shell.loadingPage"),
    scrollTop: t("shared.shell.scrollToTop"),
    region: t("shell.serverRegion")
  });

  // The tracker moves to the new region (JP where the tracker has no data), a page with
  // `?region=` changes it, any other page reloads its data.
  const shellRegions = $derived(
    (["jp", "tw", "en", "kr", "cn"] as const).map((value) => ({
      value,
      label: t(`shell.region.${value}`)
    }))
  );
  const changeRegion = (value: string): void => {
    const region = normalizeRegion(value, settings.preferredRegion);
    settings.setPreferredRegion(region);
    const target = getRegionChangeTarget(
      { pathname, searchParams: page.url.searchParams, hash: page.url.hash },
      region
    );
    if (target) void goto(`${base}${target}`);
    else void invalidateAll();
  };

  // A page keyed by `?region=` is rendered for the URL, the same for every visitor; a visitor
  // whose saved region differs is moved to the URL of their region.
  const followSavedRegion = (): void => {
    if (!settings.loaded) return;
    const target = getSavedRegionTarget(
      { pathname, searchParams: page.url.searchParams, hash: page.url.hash },
      settings.preferredRegion
    );
    if (target) void goto(`${base}${target}`, { replace: true, reset: false });
  };
  afterNavigate(followSavedRegion);

  const rebornHref = $derived(
    buildRebornHref(PUBLIC_REBORN_SITE_BASE_URL, page.url, rebornPageRoutes)
  );
  const skinLabels = $derived({
    group: t("shared.shell.skinLabel"),
    classic: t("shared.shell.skinClassic"),
    reborn: t("shared.shell.skinReborn")
  });

  // Drawer state is saved in cookies the server never reads; app.html applies the folded rail
  // before paint, and the shell takes the saved state over on mount.
  let drawerOpen = $state(true);
  let collapsedSections = $state<readonly ClassicNavSectionId[]>([]);

  let globalNotices = $state<readonly GlobalNotice[]>([]);
  $effect(() => {
    let cancelled = false;
    void Promise.resolve(data.globalNotices).then((notices) => {
      if (!cancelled) globalNotices = notices;
    });
    return () => (cancelled = true);
  });

  onMount(() => {
    const shell = readDocumentShellState(SIDEBAR_COLLAPSED_COOKIE_NAME);
    drawerOpen = shell.drawerOpen;
    collapsedSections = shell.collapsedSections;
    clearDrawerRailRootAttribute();

    const stopSettings = settings.init();
    followSavedRegion();
    void (async () => {
      try {
        await applyUiLocale(getActivatedClassicLocale() ?? resolveVisitorClassicLocale());
        await tick();
      } catch (error: unknown) {
        console.error("classic: failed to load the interface language", error);
      } finally {
        requestAnimationFrame(revealPendingUiText);
      }
    })();
    loadCloudflareWebAnalytics(PUBLIC_CF_WEB_ANALYTICS_TOKEN);
    return stopSettings;
  });
</script>

<svelte:head>
  <title>Sekai Viewer</title>
  <LinkPreviewHead url={page.url} />
</svelte:head>

<ClassicShell
  {nav}
  version={data.siteVersion}
  settingsHref={crossSiteHref(PUBLIC_CONTENT_SITE_BASE_URL, "/settings")}
  bind:drawerOpen
  bind:collapsedSections
  sharedCookieDomain={PUBLIC_SHARED_COOKIE_DOMAIN}
  navigating={navigating.to !== null || pageLeave.leaving}
  regions={shellRegions}
  region={navRegion}
  onregionchange={changeRegion}
  labels={shellLabels}
>
  {#snippet toolbarExtra()}
    {#if rebornHref}
      <SkinToggle {rebornHref} labels={skinLabels} />
    {/if}
  {/snippet}
  {#snippet beforeContent()}
    <GlobalNotificationBanner
      notices={globalNotices}
      externalLinkLabel={t("shared.shell.opensInNewWindow")}
    />
  {/snippet}

  {@render children()}
</ClassicShell>
