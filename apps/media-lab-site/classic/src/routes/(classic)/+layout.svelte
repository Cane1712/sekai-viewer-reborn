<!-- The server renders the shell the same for every visitor in English; on mount it applies the
     saved settings and activates the visitor's language. -->
<script lang="ts">
  import "../../app.css";
  import "#classic/icons/mdi.js";
  import "@platform/ui-shell/i18n-pending.css";
  import {
    PUBLIC_CF_WEB_ANALYTICS_TOKEN,
    PUBLIC_CONTENT_SITE_BASE_URL,
    PUBLIC_REBORN_SITE_BASE_URL,
    PUBLIC_SHARED_COOKIE_DOMAIN,
    PUBLIC_TOOLS_SITE_BASE_URL
  } from "$app/env/public";
  import { beforeNavigate, goto, invalidate, invalidateAll } from "$app/navigation";
  import { navigating, page } from "$app/state";
  import { onMount, tick, type Snippet } from "svelte";
  import { GlobalNotificationBanner, trackPageLeave } from "@platform/ui-shell";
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
  import {
    normalizePrimaryRegion,
    provideRegionSelection,
    supportedRegions
  } from "#lib/region-selection.svelte.js";
  import {
    activateClassicLocale,
    CLASSIC_UI_LOCALE_DEPENDENCY,
    getActivatedClassicLocale
  } from "#classic/i18n/runtime.js";
  import { setClassicText } from "#classic/i18n/text.svelte.js";
  import { resolveVisitorClassicLocale } from "#classic/i18n/visitor.js";
  import type { ClassicLocale } from "#classic/i18n/locales.js";
  import { withMediaLabPages } from "#classic/media-lab-nav.js";
  import { base, buildRebornHref, crossSiteHref, stripBase, withBase } from "#classic/paths.js";
  import { rebornPageRoutes } from "#classic/reborn-routes.js";
  import { regionSwitchTarget } from "#classic/region-switch.js";
  import {
    ClassicSettings,
    readSavedRegion,
    setClassicSettings
  } from "#classic/settings/classic-settings.svelte.js";
  import { registerClassicStoryAssetCache } from "#classic/story/asset-cache.js";
  import type { LayoutData } from "./$types";

  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  const text = setClassicText(() => data);
  const t = $derived(text.t);

  // The server and the hydrating render show English; this switches to the visitor's language
  // by re-running the root load (`+layout.ts`), which fetches that language's dictionary.
  const applyUiLocale = async (locale: ClassicLocale): Promise<void> => {
    activateClassicLocale(locale);
    settings.uiLocale = locale;
    if (data.uiLocale !== locale) await invalidate(CLASSIC_UI_LOCALE_DEPENDENCY);
  };

  const settings = setClassicSettings(
    new ClassicSettings({
      cookieDomain: PUBLIC_SHARED_COOKIE_DOMAIN,
      onUiLocaleChange: applyUiLocale
    })
  );

  // The layout stays left-to-right in every language (app.html sets `dir`).
  $effect(() => {
    document.documentElement.lang = data.uiLocale;
  });

  // Reborn's story pickers read the primary region from this context. An explicit `?region=`
  // wins; otherwise the server render uses the default and the saved region applies on mount.
  const regionSelection = provideRegionSelection();
  regionSelection.primary = normalizePrimaryRegion(page.url.searchParams.get("region"));
  $effect(() => {
    const asked = page.url.searchParams.get("region");
    if (asked !== null) regionSelection.primary = normalizePrimaryRegion(asked);
  });

  const shellRegions = $derived(
    supportedRegions.map((value) => ({ value, label: t(`region.${value}`) }))
  );

  // Saved for every site, then the page follows.
  const changeRegion = async (value: string): Promise<void> => {
    const region = normalizePrimaryRegion(value);
    settings.setPreferredRegion(region);
    regionSelection.primary = region;
    const target = regionSwitchTarget(stripBase(page.url.pathname), page.url.search, region);
    if (target.kind === "story") {
      // A reader answers 404 for a story the region does not have.
      const exists = await fetch(withBase(target.path), { method: "HEAD" }).then(
        (response) => response.ok,
        () => false
      );
      await goto(withBase(exists ? target.path : target.fallback));
    } else if (target.kind === "query") {
      await goto(withBase(target.href), { replace: true, reset: false });
    } else {
      await invalidateAll();
    }
  };

  const pageLeave = trackPageLeave(beforeNavigate);
  const pathname = $derived(stripBase(page.url.pathname));

  const trimBaseUrl = (value: string | undefined): string =>
    value?.trim().replace(/\/+$/, "") ?? "";

  const nav = $derived(
    withMediaLabPages(
      buildClassicNav({
        t,
        region: regionSelection.primary,
        // Unset bases fall back to root-relative paths, which a single-host proxy routes.
        contentBaseUrl: trimBaseUrl(PUBLIC_CONTENT_SITE_BASE_URL),
        toolsBaseUrl: trimBaseUrl(PUBLIC_TOOLS_SITE_BASE_URL),
        mediaLabBaseUrl: base,
        // The nav model compares root-relative paths, so the base is removed.
        currentUrl: { pathname, searchParams: page.url.searchParams },
        currentApp: "mediaLab"
      }),
      pathname,
      base
    )
  );

  const shellLabels = $derived({
    title: t("shared.shell.contentSite"),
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
    region: t("classic.shell.serverRegion")
  });

  // Hidden when Reborn's URL is unset.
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

  onMount(() => {
    const shell = readDocumentShellState(SIDEBAR_COLLAPSED_COOKIE_NAME);
    drawerOpen = shell.drawerOpen;
    collapsedSections = shell.collapsedSections;
    clearDrawerRailRootAttribute();

    const stopSettings = settings.init();
    if (page.url.searchParams.get("region") === null) {
      regionSelection.primary = readSavedRegion();
    }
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
    void registerClassicStoryAssetCache(data.assetBase);
    return stopSettings;
  });
</script>

<svelte:head>
  <title>Sekai Viewer</title>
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
  region={regionSelection.primary}
  onregionchange={(value) => void changeRegion(value)}
  labels={shellLabels}
>
  {#snippet toolbarExtra()}
    {#if rebornHref}
      <SkinToggle {rebornHref} labels={skinLabels} />
    {/if}
  {/snippet}
  {#snippet beforeContent()}
    <GlobalNotificationBanner
      notices={data.globalNotices}
      externalLinkLabel={t("shared.shell.opensInNewWindow")}
    />
  {/snippet}

  {@render children()}
</ClassicShell>
