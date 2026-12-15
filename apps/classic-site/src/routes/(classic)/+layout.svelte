<!-- The server renders the shell the same for every visitor, in English; on mount it applies the
     saved settings and activates the visitor's language. -->
<script lang="ts">
  import "../../app.css";
  import "#classic/icons/mdi.js";
  import "@platform/ui-shell/i18n-pending.css";
  import { version as clientVersion } from "$app/env";
  import {
    PUBLIC_CF_WEB_ANALYTICS_TOKEN,
    PUBLIC_REBORN_MEDIA_LAB_SITE_BASE_URL,
    PUBLIC_REBORN_SITE_BASE_URL,
    PUBLIC_REBORN_TOOLS_SITE_BASE_URL,
    PUBLIC_SHARED_COOKIE_DOMAIN
  } from "$app/env/public";
  import { resolve } from "$app/paths";
  import { afterNavigate, beforeNavigate, goto, invalidate, refreshAll } from "$app/navigation";
  import { navigating, page, updated } from "$app/state";
  import { onMount, tick, type Snippet } from "svelte";
  import { GlobalNotificationBanner, trackPageLeave, type GlobalNotice } from "@platform/ui-shell";
  import { fetchGlobalNotices } from "@platform/ui-shell/global-notices";
  import { loadCloudflareWebAnalytics } from "@platform/ui-shell/web-analytics";
  import { onLateI18nMessages, revealPendingUiText } from "@platform/i18n-runtime";
  import {
    ClassicShell,
    SkinToggle,
    buildClassicNav,
    clearDrawerRailRootAttribute,
    readDocumentShellState,
    type ClassicNavSectionId
  } from "@platform/ui-classic";
  import SiteUpdateNotice from "#content/lib/components/SiteUpdateNotice.svelte";
  import { DeploymentUpdateMonitor } from "#content/lib/deployment-update.svelte.js";
  import { supportedRegions, type SupportedRegion } from "#content/lib/domain/regions.js";
  import {
    DEFAULT_REGION,
    normalizeRegion,
    SIDEBAR_COLLAPSED_COOKIE_NAME
  } from "#content/lib/i18n/region.js";
  import { getCurrentListUrl } from "#content/lib/list-return.svelte.js";
  import {
    getPageQueryTarget,
    isRegionQueryRoute,
    readRegionQuery
  } from "#content/lib/region-query.js";
  import { resolveSiteVersion } from "#content/lib/site-updates.js";
  import { provideRegionSelection } from "#media-lab/lib/region-selection.svelte.js";
  import {
    activateClassicLocale,
    CLASSIC_UI_LOCALE_DEPENDENCY,
    getActivatedClassicLocale
  } from "#classic/i18n/runtime.js";
  import { setClassicText } from "#classic/i18n/text.svelte.js";
  import { resolveVisitorClassicLocale } from "#classic/i18n/visitor.js";
  import type { ClassicLocale } from "#classic/i18n/locales.js";
  import { setContentTranslationLocale } from "#classic/content-translation.svelte.js";
  import {
    appDir,
    base,
    buildRebornHref,
    stripBase,
    toRebornRouteId,
    withBase
  } from "#classic/paths.js";
  import { rebornAppOf, type RebornApp } from "#classic/reborn-apps.js";
  import { rebornPageRoutes } from "#classic/reborn-routes.js";
  import { getSavedRegionTarget } from "#classic/region-query.js";
  import {
    consumeRegionChange,
    regionChangeTarget,
    regionSwitchHref
  } from "#classic/region-switch.js";
  import {
    ClassicSettings,
    setClassicSettings
  } from "#classic/settings/classic-settings.svelte.js";
  import LinkPreviewHead from "#classic/components/LinkPreviewHead.svelte";
  import SiteVersionNotice from "#classic/components/site/SiteVersionNotice.svelte";
  import { readPageSeo } from "#classic/seo/link-preview.js";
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
    setContentTranslationLocale(locale);
  };

  const settings = setClassicSettings(
    new ClassicSettings({
      cookieDomain: PUBLIC_SHARED_COOKIE_DOMAIN,
      onUiLocaleChange: applyUiLocale
    })
  );

  // The layout stays left-to-right in every language (app.html sets `dir`); only the
  // language of the shown text follows the visitor.
  $effect(() => {
    document.documentElement.lang = data.uiLocale;
  });

  const pageLeave = trackPageLeave(beforeNavigate);
  const pathname = $derived(stripBase(page.url.pathname));
  // The Reborn app the page comes from: content, tools or media lab.
  const pageApp = $derived(rebornAppOf(pathname));

  // A page under a region, or keyed by `?region=` (the home page; the tools and media lab pages
  // that read it), shows that region's links; elsewhere the preferred region applies.
  const navRegion = $derived.by<SupportedRegion>(() => {
    const param = (page.params as { region?: string }).region;
    if (param !== undefined && (supportedRegions as readonly string[]).includes(param)) {
      return normalizeRegion(param, settings.preferredRegion);
    }
    if (isRegionQueryRoute(toRebornRouteId(page.route.id))) {
      return readRegionQuery(page.url.searchParams);
    }
    const query = page.url.searchParams.get("region");
    return pageApp !== "content" && query !== null
      ? normalizeRegion(query, settings.preferredRegion)
      : settings.preferredRegion;
  });

  const nav = $derived(
    buildClassicNav({
      t,
      region: navRegion,
      // The links are built under the base path; `currentUrl` is read without it, as the nav
      // model compares root-relative paths.
      baseUrl: base,
      currentUrl: { pathname, searchParams: page.url.searchParams }
    })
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
    region: t("settings.serverRegion")
  });

  // The app bar's region menu. A choice is saved as the Settings page saves it, then the page
  // moves to the same page in the new region; a page without a region reloads its data. A story
  // reader moves only when the new region has the story, else to the story type's picker.
  const shellRegions = $derived(
    (["jp", "tw", "en", "kr", "cn"] as const).map((value) => ({
      value,
      label: t(`settings.region.${value}`)
    }))
  );
  const changeRegion = async (value: string): Promise<void> => {
    const region = normalizeRegion(value, settings.preferredRegion);
    settings.setPreferredRegion(region);
    const target = regionChangeTarget(new URL(getCurrentListUrl().href), region, page.route.id);
    if (target.kind === "story") {
      // A reader answers 404 for a story the region does not have.
      const exists = await fetch(target.href, { method: "HEAD" }).then(
        (response) => response.ok,
        () => false
      );
      await goto(exists ? target.href : target.fallback);
    } else if (target.kind === "goto") {
      await goto(target.href, target.replace ? { replace: true, reset: false } : undefined);
    } else {
      await refreshAll();
    }
  };

  // A page keyed by `?region=` or `?spoiler=` renders for its URL, the same for every visitor.
  // A visitor whose saved region or spoiler setting differs is moved to the URL of their settings:
  // on a page load by the page query script before first paint (#classic/i18n/head-script.ts),
  // here once the settings are read.
  let settingsLoaded = $state(false);
  const pageQueryTarget = (
    url: Parameters<typeof getPageQueryTarget>[0],
    routeId: string | null
  ): URL | null =>
    settingsLoaded
      ? getPageQueryTarget(url, toRebornRouteId(routeId), {
          region: settings.preferredRegion,
          spoiler: settings.contentDisplay.showSpoilerContent
        })
      : null;

  // The media lab's Reborn components read the region from this context: the page's
  // `?region=`, else the saved region once the settings are read (the default before, as on
  // the server).
  const regionSelection = provideRegionSelection();
  const selectedRegion = (): SupportedRegion =>
    normalizeRegion(
      page.url.searchParams.get("region"),
      settingsLoaded ? settings.preferredRegion : DEFAULT_REGION
    );
  regionSelection.primary = selectedRegion();
  $effect.pre(() => {
    regionSelection.primary = selectedRegion();
  });

  // A link or goto into such a page goes to the URL of the settings instead, so the page loads
  // once with the right data. beforeNavigate does not expose a goto's options, so a goto that
  // relies on replace, state or reset must add the parameters itself.
  beforeNavigate((navigation) => {
    const { to, type, shallow, willUnload } = navigation;
    if (shallow || willUnload || (type !== "link" && type !== "goto") || !to?.url) return;
    const target = pageQueryTarget(to.url, to.route.id);
    if (!target) return;
    navigation.cancel();
    void goto(`${target.pathname}${target.search}${target.hash}`);
  });

  // A page reached through history, or showing when a setting changes, is replaced by the page
  // for the settings, and its content stays hidden meanwhile. It waits for any navigation in
  // flight, so it never replaces the page the visitor is leaving.
  const settingsTarget = $derived(pageQueryTarget(page.url, page.route.id));
  $effect(() => {
    if (settingsTarget === null || navigating.to !== null) return;
    void goto(`${settingsTarget.pathname}${settingsTarget.search}${settingsTarget.hash}`, {
      replace: true,
      reset: false
    });
  });

  // The tools' event calculator, opened without `?region=`, moves to the visitor's region once
  // the settings are read (JP, the page's default, stays).
  const followSavedToolsRegion = (): void => {
    if (!settingsLoaded) return;
    const target = getSavedRegionTarget(
      { pathname, searchParams: page.url.searchParams, hash: page.url.hash },
      settings.preferredRegion
    );
    if (target) void goto(withBase(target), { replace: true, reset: false });
  };
  afterNavigate(followSavedToolsRegion);

  // A region chosen on the Settings page carries over to the page the visitor goes back to.
  afterNavigate(({ type, from, to }) => {
    if (!from || !to || stripBase(from.url.pathname) !== "/settings") return;
    const region = consumeRegionChange();
    if (type !== "popstate" || region === null) return;
    const target = regionSwitchHref(to.url, region, to.route.id);
    if (target) void goto(target, { replace: true });
  });

  // The Classic | Reborn switch: the same page on the Reborn site of the page's app (content,
  // tools or media lab), hidden when that site's URL is unset. The address includes query
  // changes made through shallow routing.
  const rebornBaseUrls: Readonly<Record<RebornApp, string | undefined>> = {
    content: PUBLIC_REBORN_SITE_BASE_URL,
    tools: PUBLIC_REBORN_TOOLS_SITE_BASE_URL,
    mediaLab: PUBLIC_REBORN_MEDIA_LAB_SITE_BASE_URL
  };
  const rebornHref = $derived(
    buildRebornHref(rebornBaseUrls[pageApp], getCurrentListUrl(), rebornPageRoutes[pageApp])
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
  const siteVersion = $derived(resolveSiteVersion(data.siteVersion));
  const deploymentUpdate = new DeploymentUpdateMonitor({
    clientVersion,
    // SvelteKit serves the build name at `<base>/<appDir>/version.json`.
    versionUrl: `${base}/${appDir}/version.json`
  });

  $effect(() => {
    if (updated.current) void deploymentUpdate.detect();
  });

  // A dictionary that missed the first-paint budget keeps downloading; once it arrives,
  // re-running the root load swaps the English for it, read from the cache.
  onMount(() =>
    onLateI18nMessages(() => {
      invalidate(CLASSIC_UI_LOCALE_DEPENDENCY).catch((error: unknown) => {
        console.error("classic: failed to show the late interface language", error);
      });
    })
  );

  onMount(() => {
    const shell = readDocumentShellState(SIDEBAR_COLLAPSED_COOKIE_NAME);
    drawerOpen = shell.drawerOpen;
    collapsedSections = shell.collapsedSections;
    clearDrawerRailRootAttribute();

    const stopSettings = settings.init();
    settingsLoaded = true;
    followSavedToolsRegion();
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
    void fetchGlobalNotices(`${base}/api`, fetch).then((notices) => {
      globalNotices = notices;
    });
    void registerClassicStoryAssetCache(data.assetBase);
    const stopDeploymentUpdate = deploymentUpdate.listen(() => updated.current);
    return () => {
      stopDeploymentUpdate();
      stopSettings();
    };
  });
</script>

<svelte:head>
  <title>Sekai Viewer</title>
  <LinkPreviewHead url={page.url} seo={readPageSeo(page.data)} />
</svelte:head>

<ClassicShell
  {nav}
  version={siteVersion}
  settingsHref={resolve("/(classic)/settings")}
  bind:drawerOpen
  bind:collapsedSections
  sharedCookieDomain={PUBLIC_SHARED_COOKIE_DOMAIN}
  navigating={navigating.to !== null || pageLeave.leaving}
  regions={shellRegions}
  region={navRegion}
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
      notices={globalNotices}
      externalLinkLabel={t("shared.shell.opensInNewWindow")}
    />
    <!-- Kept mounted and empty so the prompt is announced when it appears. -->
    <div role="status" data-deployment-update-region>
      {#if deploymentUpdate.visible}
        <div class="pb-4">
          <SiteUpdateNotice
            alert={false}
            title={t("updates.deployment.title")}
            message={t("updates.deployment.message")}
            actionLabel={t("updates.deployment.reloadLabel")}
            actionIcon="mdi:reload"
            dismissLabel={t("updates.deployment.dismissLabel")}
            onRead={() => deploymentUpdate.reload()}
            onDismiss={() => deploymentUpdate.dismiss()}
          />
        </div>
      {/if}
    </div>
    <SiteVersionNotice siteVersion={data.siteVersion} enabled={!deploymentUpdate.visible} />
  {/snippet}

  {#if settingsTarget === null}
    {@render children()}
  {/if}
</ClassicShell>
