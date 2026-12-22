<script lang="ts">
  import { goToView, navigate } from "#lib/navigate.js";
  import "../app.css";
  import { afterNavigate, beforeNavigate, onNavigate, replaceState } from "$app/navigation";
  import { navigating, page } from "$app/state";
  import { revealPendingUiText } from "@platform/i18n-runtime";
  import { onMount, tick, untrack, type Snippet } from "svelte";
  import { MediaQuery } from "svelte/reactivity";
  import MiniPlayer from "#lib/audio/MiniPlayer.svelte";
  import CompareTray from "#lib/views/me/CompareTray.svelte";
  import { player } from "#lib/audio/player.svelte.js";
  import AppHeader from "#lib/components/AppHeader.svelte";
  import Dock from "#lib/components/Dock.svelte";
  import PageSweep from "#lib/components/PageSweep.svelte";
  import { prepareHits } from "#lib/motion/hit.js";
  import SideNav from "#lib/components/SideNav.svelte";
  import { resolveVisitorUiLocale } from "#lib/i18n/client-locale.js";
  import { setTextContext } from "#lib/i18n/context.js";
  import { createNeoText } from "#lib/i18n/runtime.js";
  import { showUiLocale, uiLocaleState } from "#lib/i18n/ui-locale.svelte.js";
  import { isTypingTarget, matchShortcut } from "#lib/keyboard/shortcuts.js";
  import LayerHost from "#lib/layers/LayerHost.svelte";
  import {
    currentLayers,
    moveLayersToRegion,
    openAddServer,
    openHref,
    openLayer,
    pageUrl,
    settleLayersAfterLoad
  } from "#lib/layers/controller.js";
  import { contentLayerFor, layerRegistry, layerTitleKey } from "#lib/layers/layers.js";
  import { PageSweepTimeline } from "#lib/motion/page-sweep.svelte.js";
  import { changesPage, navDirection } from "#lib/motion/page-transition.js";
  import { findNavEntry, navEntries } from "#lib/nav.js";
  import { local } from "#lib/local/local-store.svelte.js";
  import { account } from "#lib/account/account.svelte.js";
  import { prefs } from "#lib/prefs/prefs.svelte.js";
  import { notificationAccess } from "#lib/reminders/permission.svelte.js";
  import { readPushOpenMessage } from "#lib/reminders/push-message.js";
  import { pushStatus } from "#lib/reminders/push-status.svelte.js";
  import {
    PushSyncer,
    pushSettingsFor,
    pushSupported,
    SERVICE_WORKER_URL,
    storePushText
  } from "#lib/reminders/push.js";
  import { playedRegionsFor, shouldAskToAdd, timeZoneFor } from "#lib/prefs/prefs.js";
  import { displayFormat, displayTimeZone } from "#lib/prefs/display-time-zone.svelte.js";
  import { requestSearchFocus } from "#lib/search-focus.js";
  import { backgroundLoad, trackLoad } from "#lib/loading.svelte.js";
  import { currentView, viewHref } from "#lib/prefs/view-url.js";
  import { regionPick } from "#lib/prefs/region-pick.svelte.js";
  import { viewTarget, type ViewSettings } from "#lib/view-query.js";
  import { vocalName } from "#lib/views/song/vocal-label.js";
  import type { LayoutData } from "./$types";

  let { data, children }: { data: LayoutData; children: Snippet } = $props();

  const text = $derived(createNeoText(data.uiLocale, data.i18nMessages));
  // Set once the startup language load has settled.
  let uiReady = $state(false);
  setTextContext(() => text);

  const layers = $derived(currentLayers());
  const desktop = new MediaQuery("min-width: 64rem", true);
  const labelFor = (pathname: string): string => {
    const entry = findNavEntry(pathname);
    if (entry) return text.t(entry.labelKey);
    if (pathname === "/player") return text.t("player.title");
    if (pathname === "/admin") return text.t("admin.title");
    if (pathname === "/support") return text.t("support.title");
    if (pathname === "/link/patreon" || pathname === "/redeem") return text.t("support.mine");
    if (pathname === "/vote") return text.t("vote.title");
    if (pathname === "/updates") return text.t("updates.title");
    // A content page (a card, an event…) is named like its layer.
    const content = contentLayerFor(pathname);
    return text.t(content ? layerTitleKey(content, pathname) : "nav.now");
  };
  const pageLabel = $derived(labelFor(pageUrl().pathname));

  // A desktop full layer keeps the header and the navigation usable; sheets, the gallery viewer
  // and every phone layer make the rest of the page inert.
  const modal = $derived(
    layers.length > 0 &&
      (!desktop.current || layers.some((entry) => layerRegistry[entry.id].presentation !== "full"))
  );

  let headerSearch = $state<HTMLInputElement>();

  onMount(() => {
    window.neoStarted = true;
  });

  // ---- settings and language, in the browser only ----
  onMount(() => {
    // iOS Safari applies :active (the held look of every control, app.css) only once the
    // document listens for touches.
    document.addEventListener("touchstart", () => {}, { passive: true });
    settleLayersAfterLoad();
    prefs.load();
    local.load();
    void account.start();
    // The queue of the site's player; songs it reads later are named in the current language.
    player.load({ label: (vocal, all) => vocalName(text, vocal, all) });
    prepareHits();
    void (async () => {
      try {
        await showUiLocale(resolveVisitorUiLocale());
        await tick();
      } catch (error: unknown) {
        console.error("sekai-viewer-neo: failed to load the interface language", error);
      } finally {
        uiReady = true;
        requestAnimationFrame(() => {
          revealPendingUiText();
          // The launch animation (src/app.html) holds until the page is ready.
          dispatchEvent(new Event("neo:ready"));
        });
      }
    })();
  });

  // A link into a page that reads the server or the spoiler switch from its URL gets them in its
  // href as the pointer, a finger or the focus reaches it, before SvelteKit preloads it: the
  // preload, the click and "open in a new tab" all use the visitor's URL.
  onMount(() => {
    const carryView = (event: Event): void => {
      const anchor = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(anchor instanceof HTMLAnchorElement) || anchor.origin !== location.origin) return;
      const href = anchor.getAttribute("href") ?? "";
      const next = viewHref(href);
      if (next !== href) anchor.setAttribute("href", next);
    };
    const types = ["mouseover", "focusin", "touchstart", "mousedown"] as const;
    for (const type of types) addEventListener(type, carryView, { capture: true, passive: true });
    return () => {
      for (const type of types) removeEventListener(type, carryView, { capture: true });
    };
  });

  // Reminders (settings › Reminders) arrive as push messages: this browser's subscription and the
  // settings sekai-api plans them from are kept in step while notifications are allowed, and a
  // tapped notification opens its page here.
  let pushSyncer: PushSyncer | null = null;
  onMount(() => {
    notificationAccess.refresh();
    if (!pushSupported()) return;
    const workers = navigator.serviceWorker;
    pushSyncer = new PushSyncer(
      {
        fetch,
        ready: async () => {
          // SvelteKit builds the worker as an ES module (it imports /_app/env.js), so a
          // classic registration fails to evaluate it.
          await workers.register(SERVICE_WORKER_URL, { type: "module" });
          return workers.ready;
        },
        existing: () => workers.getRegistration()
      },
      (ok) => {
        pushStatus.failed = !ok;
      }
    );
    const onMessage = (event: MessageEvent): void => {
      const message = readPushOpenMessage(event.data);
      if (!message) return;
      // Tells the worker the page is handled here; without it, the worker loads the page.
      event.ports[0]?.postMessage(true);
      if (!openHref(message.href)) navigate(message.href);
    };
    workers.addEventListener("message", onMessage);
    return () => {
      workers.removeEventListener("message", onMessage);
      pushSyncer?.stop();
      pushSyncer = null;
    };
  });

  $effect(() => {
    if (!local.loaded || notificationAccess.state !== "granted") return;
    const settings = pushSettingsFor({
      switches: prefs.current.reminders,
      regions: playedRegionsFor(prefs.current),
      oshi: local.data.oshi,
      liveReminders: local.data.reminders,
      timeZone: timeZoneFor(prefs.current)
    });
    pushSyncer?.request(settings);
    if (settings) {
      const current = text;
      storePushText((key) => current.t(key)).catch(() => {
        // Storage blocked: notifications are written in English.
      });
    }
  });

  $effect(() => {
    prefs.apply(document.documentElement);
  });

  // Dates and times follow Settings › Time.
  $effect(() => {
    displayTimeZone.current = timeZoneFor(prefs.current);
    displayFormat.date = prefs.current.dateFormat;
    displayFormat.clock = prefs.current.clock;
  });

  $effect(() => {
    document.documentElement.lang = data.uiLocale;
  });

  // ---- page transitions (settings › Animations › Page changes) ----
  // Wipe: the panel covers the content area the moment a navigation starts, holds while the
  // next page loads and sweeps off once it is in place (PageSweepTimeline). Slide and fade run
  // as view transitions once the next page is loaded (data-page on <html>); while they wait,
  // for a page change without one, for new results on the same page and for a reload of the
  // page's data (a new server or language), a thin bar runs from the moment it starts.
  const sweep = new PageSweepTimeline(() => prefs.scale);
  let navLoading = $state(false);
  const loading = $derived(navLoading || backgroundLoad.active);
  const busy = $derived(sweep.covering || loading);
  // The bar stays up for a moment even when the load is quick, so a tap always shows.
  const BAR_MIN_MS = 350;
  let barShown = $state(false);
  let barSince = 0;
  let barTimer: ReturnType<typeof setTimeout> | undefined;
  $effect(() => {
    const on = loading;
    untrack(() => {
      clearTimeout(barTimer);
      if (on) {
        if (!barShown) barSince = performance.now();
        barShown = true;
        return;
      }
      const left = BAR_MIN_MS - (performance.now() - barSince);
      if (left <= 0) barShown = false;
      else barTimer = setTimeout(() => (barShown = false), left);
    });
  });

  // `navigating` does not say whether a navigation is shallow; its beforeNavigate call does.
  let shallowNav = false;
  beforeNavigate((navigation) => {
    shallowNav = navigation.shallow;
  });

  // The visitor's server and spoiler setting travel in the URL where a page reads them
  // (#lib/view-query), so every URL renders the same for everyone and the edge can keep it.
  // `navigate` and layer links add them; a plain link into such a page is sent on with them.
  beforeNavigate((navigation) => {
    const { to, type, willUnload } = navigation;
    if (!prefs.loaded || willUnload || type !== "link" || !to?.url) return;
    const target = viewTarget(to.url, currentView());
    if (target === null) return;
    navigation.cancel();
    navigate(target.href);
  });

  // The page in view follows a change of the setting (or a history step to an older URL): its
  // URL is replaced, which loads its data again; the open layers stay. A server just picked
  // goes in the address bar at once, so a reload during the load keeps it. Open content layers
  // move to the same item on the new server; the page under them follows once they close.
  let shownView: ViewSettings | null = null;
  // The URL the visit opened on, while it names its own server (a shared link): only it keeps
  // that server. Any other URL, an older history entry included, takes the visitor's.
  // A pick of the server already saved (on a shared link showing another) lets go of it too.
  let sharedHref: string | null = null;
  let picksSeen = 0;
  $effect(() => {
    const view = currentView();
    const url = page.url;
    const picks = regionPick.count;
    if (!prefs.loaded || navigating.to !== null) return;
    untrack(() => {
      const changed = shownView !== null && shownView.region !== view.region;
      if (currentLayers().some((entry) => entry.href !== undefined)) {
        if (changed && shownView !== null) moveLayersToRegion(shownView.region, view.region);
        return;
      }
      const picked = picks !== picksSeen;
      picksSeen = picks;
      if (shownView === null) sharedHref = url.href;
      else if (changed || picked || url.href !== sharedHref) sharedHref = null;
      shownView = view;
      const target = viewTarget(url, view, sharedHref === null);
      if (target === null) {
        welcomeOnce();
        return;
      }
      if (sharedHref === null) void replaceState(target.href, page.state);
      void trackLoad(() =>
        goToView(target.href, { replace: true, reset: false, state: page.state })
      );
    });
  });

  // The first visit, once its URL fits the settings: My servers starts as the server in use
  // and the welcome sheet opens, once the interface language has loaded (opening it is a
  // navigation, which would drop the language's load).
  let welcomeDue = $state(false);
  const welcomeOnce = (): void => {
    if (prefs.current.playedRegions !== null) return;
    prefs.set("playedRegions", [prefs.current.region]);
    welcomeDue = true;
  };
  $effect(() => {
    if (!welcomeDue || !uiReady || navigating.to !== null) return;
    welcomeDue = false;
    untrack(() => openLayer("welcome"));
  });

  // A navigation (opening a layer is one) drops a language load still running: once it has
  // landed, the chosen language loads again if the text is still another's.
  afterNavigate(() => {
    if (uiReady && data.uiLocale !== uiLocaleState.current) {
      void showUiLocale(uiLocaleState.current).catch((error: unknown) => {
        console.error("sekai-viewer-neo: failed to load the interface language", error);
      });
    }
  });

  // Marking a card or song on a server not among My servers asks once to add it.
  onMount(() =>
    local.onAccountAdd((region, kind) => {
      if (shouldAskToAdd(prefs.current, region)) openAddServer(region, kind);
    })
  );

  $effect(() => {
    const to = navigating.to;
    const from = navigating.from;
    const delta = navigating.type === "popstate" ? navigating.delta : undefined;
    const unload = navigating.willUnload;
    untrack(() => {
      if (!to) {
        navLoading = false;
        sweep.end();
        return;
      }
      // Opening, closing or retabbing a layer is a shallow navigation: nothing loads for the
      // page, and a content layer shows its own loading inside it (LayerLoading).
      if (unload || shallowNav) return;
      const fromPath = from?.url.pathname;
      const toPath = to.url.pathname;
      if (changesPage(fromPath, toPath) && !prefs.reducedMotion && prefs.fx.page === "wipe") {
        const dir = navDirection(fromPath!, toPath, delta);
        sweep.start(labelFor(toPath), dir);
      } else if (!sweep.covering) {
        navLoading = true;
      }
    });
  });

  onNavigate((navigation) => {
    const from = navigation.from?.url.pathname;
    const to = navigation.to?.url.pathname;
    if (navigation.shallow || !changesPage(from, to)) return;
    const root = document.documentElement;
    const transitions = !prefs.reducedMotion && !!document.startViewTransition;
    const swap = (dir: string): Promise<void> =>
      new Promise((resolve) => {
        root.dataset.navDir = dir;
        const transition = document.startViewTransition(async () => {
          resolve();
          await navigation.complete;
        });
        // Skipped when the page is hidden; the navigation still completes.
        transition.ready.catch(() => {});
        void transition.finished.finally(() => {
          delete root.dataset.navDir;
        });
      });
    if (sweep.current) {
      // The pages swap once the panel covers them; the current-entry marks glide meanwhile.
      const dir = sweep.current.dir;
      return sweep.covered().then(() => (transitions ? swap(dir) : undefined));
    }
    if (!transitions || prefs.fx.page === "none") return;
    return swap(
      navDirection(from!, to!, navigation.type === "popstate" ? navigation.delta : undefined)
    );
  });

  // ---- keyboard shortcuts (DESIGN.md › Keyboard) ----
  const focusSearch = (): void => {
    if (desktop.current && headerSearch) {
      headerSearch.focus();
      headerSearch.select();
    } else if (pageUrl().pathname === "/library") {
      document.querySelector<HTMLInputElement>("#library-query")?.focus();
    } else {
      requestSearchFocus();
      navigate("/library");
    }
  };

  const onkeydown = (event: KeyboardEvent): void => {
    if (event.defaultPrevented || event.isComposing || layers.length > 0) return;
    const action = matchShortcut(
      {
        key: event.key,
        ctrlKey: event.ctrlKey,
        metaKey: event.metaKey,
        altKey: event.altKey,
        shiftKey: event.shiftKey,
        typing: isTypingTarget(event.target)
      },
      { singleKeys: prefs.current.shortcuts }
    );
    if (action === null) return;
    event.preventDefault();
    if (action.type === "focus-search") focusSearch();
    else if (action.type === "open-layer") openLayer(action.id);
    else {
      const entry = navEntries.find((candidate) => candidate.id === action.id);
      if (entry) navigate(entry.href);
    }
  };
</script>

<svelte:window {onkeydown} />

<a
  href="#main"
  class="fixed top-2 left-2 z-50 -translate-y-20 bg-fg px-4 py-3 font-bold text-bg transition-transform focus:translate-y-0"
  >{text.t("shared.shell.skipToMain")}</a
>

<div class="flex min-h-dvh flex-col" inert={modal}>
  <AppHeader bind:searchInput={headerSearch} />
  <div class="flex flex-1">
    <SideNav />
    <main
      id="main"
      tabindex="-1"
      class="min-w-0 flex-1 pb-[calc(var(--dock-space)+var(--compare-space))] outline-none [view-transition-name:page] lg:pb-(--compare-space)"
      aria-busy={busy}
      inert={layers.length > 0}
    >
      {@render children()}
    </main>
  </div>
</div>

<div class="contents" inert={layers.length > 0}><Dock /></div>
<div class="contents" inert={modal}><MiniPlayer /></div>

<PageSweep sweep={sweep.current} />
{#if barShown}
  <div
    class="nav-progress pointer-events-none fixed inset-x-0 top-0 z-35 h-0.75 lg:top-(--shell-top) lg:left-(--shell-left)"
    aria-hidden="true"
  ></div>
{/if}

<LayerHost stack={layers} {pageLabel} />
<CompareTray />
