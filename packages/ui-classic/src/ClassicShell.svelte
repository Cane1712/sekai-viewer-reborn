<script lang="ts" module>
  export type ClassicShellLabels = {
    title: string;
    drawerTitle: string;
    back: string;
    settings: string;
    more: string;
    openDrawer: string;
    closeDrawer: string;
    navigation: string;
    skipToMain: string;
    loadingPage: string;
    scrollTop: string;
    /** Label of the app bar's region menu button and its menu. */
    region: string;
  };

  export type ClassicShellRegion = { value: string; label: string };
</script>

<script lang="ts">
  import Icon from "@iconify/svelte";
  import { tick, type Snippet } from "svelte";
  import NavigationProgress from "./NavigationProgress.svelte";
  import { classicIcon } from "./icons";
  import { focusTrap, lockScroll } from "./dom";
  import type { ClassicNavItem, ClassicNavSection, ClassicNavSectionId } from "./nav";
  import {
    CLASSIC_DRAWER_OPEN_COOKIE_NAME,
    CLASSIC_NAV_COLLAPSED_COOKIE_NAME,
    buildCollapsedSectionsCookie,
    buildDrawerOpenCookie,
    saveShellCookie
  } from "./shell-state";
  import Collapse from "./Collapse.svelte";
  import Menu from "./Menu.svelte";
  import ScrollTop from "./ScrollTop.svelte";
  import SnackbarHost from "./SnackbarHost.svelte";
  import { SnackbarQueue, setSnackbars } from "./snackbar.svelte";

  type Props = {
    /** From `buildClassicNav`. */
    nav: readonly ClassicNavSection[];
    /** Shown small after the title, e.g. "0.6.1". */
    version?: string;
    settingsHref: string;
    /** Desktop drawer open (240px) rather than the icon rail. */
    drawerOpen?: boolean;
    collapsedSections?: readonly ClassicNavSectionId[];
    /**
     * Parent domain the drawer cookies are shared on (`PUBLIC_SHARED_COOKIE_DOMAIN`, already
     * normalised); unset, empty, or not covering the page's host keeps them host-only.
     */
    sharedCookieDomain?: string | null;
    /** True while a navigation is pending; drives the progress bar. */
    navigating?: boolean;
    /**
     * Regions for the app bar's region menu; the menu is left out without them. `region` is
     * checked; `onregionchange` stores the choice and moves the page.
     */
    regions?: readonly ClassicShellRegion[];
    region?: string;
    onregionchange?: (region: string) => void;
    labels?: Partial<ClassicShellLabels>;
    /** Extra content at the top of `main`, above the page (notices). */
    beforeContent?: Snippet;
    /** App bar content after the title on both bars, such as the skin switch. */
    toolbarExtra?: Snippet;
    children: Snippet;
  };

  let {
    nav,
    version,
    settingsHref,
    drawerOpen = $bindable(true),
    collapsedSections = $bindable([]),
    sharedCookieDomain = null,
    navigating = false,
    regions = [],
    region,
    onregionchange,
    labels = {},
    beforeContent,
    toolbarExtra,
    children
  }: Props = $props();

  const text = $derived<ClassicShellLabels>({
    title: "Sekai Viewer",
    drawerTitle: "Function List",
    back: "Back",
    settings: "Settings",
    more: "More",
    openDrawer: "Open drawer",
    closeDrawer: "Close drawer",
    navigation: "Navigation",
    skipToMain: "Skip to main content",
    loadingPage: "Loading page",
    scrollTop: "Scroll back to top",
    region: "Server Region",
    ...labels
  });

  const id = $props.id();
  const mainId = `${id}-main`;
  const mobileDrawerId = `${id}-mobile-drawer`;

  const snackbars = new SnackbarQueue();
  setSnackbars(snackbars);

  let mobileOpen = $state(false);
  let moreOpen = $state(false);
  let moreButton = $state<HTMLButtonElement | null>(null);
  let regionOpen = $state(false);
  let regionButton = $state<HTMLButtonElement | null>(null);
  const hasRegions = $derived(regions.length > 0 && onregionchange !== undefined);
  const chooseRegion = (next: string): void => {
    if (next !== region) onregionchange?.(next);
  };
  let navigationBusy = $state(false);
  let navigationDimmed = $state(false);

  // Nested items start expanded when one of their pages is open; the choice is not persisted.
  let expandedItems = $state<Record<string, boolean>>({});
  const isItemExpanded = (item: ClassicNavItem): boolean => expandedItems[item.id] ?? item.active;

  const setDesktopOpen = (open: boolean): void => {
    drawerOpen = open;
    saveShellCookie(
      CLASSIC_DRAWER_OPEN_COOKIE_NAME,
      (domain) => buildDrawerOpenCookie(open, domain),
      sharedCookieDomain
    );
  };

  const toggleSection = (sectionId: ClassicNavSectionId): void => {
    collapsedSections = collapsedSections.includes(sectionId)
      ? collapsedSections.filter((idValue) => idValue !== sectionId)
      : [...collapsedSections, sectionId];
    const collapsed = collapsedSections;
    saveShellCookie(
      CLASSIC_NAV_COLLAPSED_COOKIE_NAME,
      (domain) => buildCollapsedSectionsCookie(collapsed, domain),
      sharedCookieDomain
    );
  };

  const DRAWER_WIDTH = 240;
  let dragOffset = $state<number | null>(null);
  let dragStart: { x: number; y: number; offset: number; time: number } | null = null;
  let dragAxis: "x" | "y" | null = null;

  // The focus trap returns focus to the menu button when it is released.
  const closeMobile = (): void => {
    mobileOpen = false;
  };

  let mobilePaper = $state<HTMLElement | null>(null);

  $effect(() => {
    if (!mobileOpen || !mobilePaper) return;
    const unlock = lockScroll();
    const trap = focusTrap(mobilePaper);
    return () => {
      trap.destroy();
      unlock();
    };
  });

  let main = $state<HTMLElement | null>(null);

  // Keep in step with the desktop breakpoint in classic.css, which hides the temporary drawer.
  const DESKTOP_QUERY = "(min-width: 900px)";

  // Widening the window past the breakpoint hides the open temporary drawer without closing it,
  // which would leave the page scroll-locked and focus trapped in a hidden dialog.
  $effect(() => {
    if (!mobileOpen || typeof window.matchMedia !== "function") return;
    const desktop = window.matchMedia(DESKTOP_QUERY);
    const closeOnDesktop = (): void => {
      if (!desktop.matches) return;
      dragOffset = null;
      dragStart = null;
      closeMobile();
      // The trap returns focus to the mobile menu button, which the desktop layout hides.
      void tick().then(() => {
        const active = document.activeElement;
        if (active === null || active === document.body || mobilePaper?.contains(active))
          main?.focus({ preventScroll: true });
      });
    };
    closeOnDesktop();
    desktop.addEventListener("change", closeOnDesktop);
    return () => desktop.removeEventListener("change", closeOnDesktop);
  });

  /** The first character of a label, shown in the rail for a nested item without an icon. */
  const initialOf = (label: string): string => Array.from(label.trim())[0] ?? "";

  const onTouchStart = (event: TouchEvent, fromEdge: boolean): void => {
    const touch = event.touches[0];
    if (!touch || event.touches.length > 1) return;
    if (fromEdge && mobileOpen) return;
    dragStart = {
      x: touch.clientX,
      y: touch.clientY,
      offset: mobileOpen ? 0 : -DRAWER_WIDTH,
      time: performance.now()
    };
    dragAxis = null;
  };

  const onTouchMove = (event: TouchEvent): void => {
    const touch = event.touches[0];
    if (!dragStart || !touch) return;
    const dx = touch.clientX - dragStart.x;
    const dy = touch.clientY - dragStart.y;
    if (dragAxis === null && Math.hypot(dx, dy) > 8)
      dragAxis = Math.abs(dx) > Math.abs(dy) ? "x" : "y";
    if (dragAxis !== "x") return;
    dragOffset = Math.min(0, Math.max(-DRAWER_WIDTH, dragStart.offset + dx));
  };

  const onTouchEnd = (event: TouchEvent): void => {
    if (!dragStart || dragOffset === null) {
      dragStart = null;
      return;
    }
    const touch = event.changedTouches[0];
    const elapsed = Math.max(1, performance.now() - dragStart.time);
    const velocity = touch ? (touch.clientX - dragStart.x) / elapsed : 0;
    const open = velocity > 0.4 ? true : velocity < -0.4 ? false : dragOffset > -DRAWER_WIDTH / 2;
    dragOffset = null;
    dragStart = null;
    if (open) mobileOpen = true;
    else if (mobileOpen) closeMobile();
  };

  const mobileTransform = $derived(dragOffset === null ? undefined : `translateX(${dragOffset}px)`);
  const backdropOpacity = $derived(
    dragOffset === null ? (mobileOpen ? 1 : 0) : 1 + dragOffset / DRAWER_WIDTH
  );
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === "Escape" && mobileOpen) closeMobile();
  }}
/>

<a class="cv-shell__skip" href={`#${mainId}`}>{text.skipToMain}</a>

<div class="cv-shell__progress" style="position: relative; z-index: var(--cv-z-tooltip)">
  <NavigationProgress
    active={navigating}
    label={text.loadingPage}
    bind:busy={navigationBusy}
    bind:dimmed={navigationDimmed}
  />
</div>

{#snippet itemIcon(item: ClassicNavItem)}
  <span class="cv-list-item-icon" aria-hidden="true">
    {#if item.icon}<Icon icon={classicIcon(item.icon)} />{:else}<span class="cv-shell__nav-initial"
        >{initialOf(item.label)}</span
      >{/if}
  </span>
{/snippet}

{#snippet navLink(item: ClassicNavItem, rail: boolean, onnavigate?: () => void)}
  {#if item.href && !item.disabled}
    <a
      class={["cv-list-item-button", "cv-shell__link", item.active && "cv-shell__link--active"]}
      href={item.href}
      aria-current={item.active ? "page" : undefined}
      title={rail ? item.label : undefined}
      data-sveltekit-preload-data={item.crossApp ? "false" : undefined}
      data-sveltekit-reload={item.crossApp ? "" : undefined}
      onclick={() => onnavigate?.()}
    >
      {@render itemIcon(item)}
      <span class="cv-list-item-text"
        ><span class="cv-list-item-text__primary">{item.label}</span></span
      >
    </a>
  {:else}
    <span
      class={["cv-list-item-button", "cv-shell__link"]}
      aria-disabled="true"
      title={rail ? item.label : undefined}
    >
      {@render itemIcon(item)}
      <span class="cv-list-item-text"
        ><span class="cv-list-item-text__primary">{item.label}</span></span
      >
    </span>
  {/if}
{/snippet}

{#snippet drawerContent(variant: "desktop" | "mobile")}
  {@const rail = variant === "desktop" && !drawerOpen}
  {@const onnavigate = variant === "mobile" ? () => (mobileOpen = false) : undefined}
  <div class="cv-shell__drawer-header">
    <span class="cv-h6 cv-shell__drawer-title">{text.drawerTitle}</span>
    {#if variant === "desktop"}
      <button
        type="button"
        class="cv-icon-button"
        aria-label={text.closeDrawer}
        aria-expanded="true"
        onclick={() => setDesktopOpen(false)}
      >
        <Icon icon={classicIcon("mdi:chevron-left")} />
      </button>
    {/if}
  </div>
  <hr class="cv-divider" />
  <nav class="cv-shell__nav" aria-label={text.navigation}>
    <ul class="cv-list">
      {#each nav as section (section.id)}
        {@const expanded = !collapsedSections.includes(section.id)}
        {@const sectionId = `${id}-${variant}-section-${section.id}`}
        <li>
          <button
            type="button"
            class="cv-list-item-button cv-shell__section-button"
            aria-expanded={expanded}
            aria-controls={sectionId}
            aria-label={rail ? section.label : undefined}
            onclick={() => toggleSection(section.id)}
          >
            <span class="cv-body1 cv-shell__section-label">{section.label}</span>
            <span class="cv-shell__section-icon" aria-hidden="true">
              <Icon icon={classicIcon(expanded ? "mdi:chevron-up" : "mdi:chevron-down")} />
            </span>
          </button>
          <Collapse open={expanded} id={sectionId}>
            <ul class="cv-list cv-list--plain">
              {#each section.items as item (item.id)}
                <li>
                  {#if item.children}
                    {@const itemExpanded = isItemExpanded(item)}
                    {@const childrenId = `${id}-${variant}-children-${item.id}`}
                    <button
                      type="button"
                      class={[
                        "cv-list-item-button",
                        "cv-shell__link",
                        item.active && "cv-shell__link--active"
                      ]}
                      aria-expanded={itemExpanded}
                      aria-controls={childrenId}
                      title={rail ? item.label : undefined}
                      disabled={item.disabled}
                      onclick={() => (expandedItems[item.id] = !itemExpanded)}
                    >
                      {@render itemIcon(item)}
                      <span class="cv-list-item-text"
                        ><span class="cv-list-item-text__primary">{item.label}</span></span
                      >
                    </button>
                    <Collapse open={itemExpanded} id={childrenId} unmountOnExit>
                      <ul class="cv-list cv-list--plain cv-shell__children">
                        {#each item.children as child (child.id)}
                          <li>{@render navLink(child, rail, onnavigate)}</li>
                        {/each}
                      </ul>
                    </Collapse>
                  {:else}
                    {@render navLink(item, rail, onnavigate)}
                  {/if}
                </li>
              {/each}
            </ul>
          </Collapse>
        </li>
      {/each}
    </ul>
  </nav>
{/snippet}

<div class={["cv-shell", !drawerOpen && "cv-shell--rail"]}>
  <header class="cv-app-bar cv-shell__app-bar cv-shell__app-bar--desktop">
    <div class="cv-toolbar">
      <button
        type="button"
        class="cv-icon-button cv-icon-button--inherit cv-icon-button--large cv-icon-button--edge-start cv-shell__menu-button"
        aria-label={text.openDrawer}
        aria-expanded={drawerOpen}
        onclick={() => setDesktopOpen(true)}
      >
        <Icon icon={classicIcon("mdi:menu")} />
      </button>
      <span class="cv-h6 cv-shell__title">{text.title} <small>{version}</small></span>
      {@render toolbarExtra?.()}
      <button
        type="button"
        class="cv-icon-button cv-icon-button--inherit cv-shell__action"
        aria-label={text.back}
        title={text.back}
        onclick={() => history.back()}
      >
        <Icon icon={classicIcon("mdi:arrow-left")} />
      </button>
      {#if hasRegions}
        <button
          bind:this={regionButton}
          type="button"
          class="cv-icon-button cv-icon-button--inherit cv-shell__action"
          aria-label={text.region}
          title={text.region}
          aria-haspopup="menu"
          aria-expanded={regionOpen}
          onclick={() => (regionOpen = true)}
        >
          <Icon icon={classicIcon("mdi:earth")} />
        </button>
      {/if}
      <a
        class="cv-icon-button cv-icon-button--inherit cv-shell__action"
        href={settingsHref}
        aria-label={text.settings}
        title={text.settings}
      >
        <Icon icon={classicIcon("mdi:cog")} />
      </a>
    </div>
  </header>

  <header class="cv-app-bar cv-shell__app-bar cv-shell__app-bar--mobile">
    <div class="cv-toolbar">
      <button
        type="button"
        class="cv-icon-button cv-icon-button--inherit cv-icon-button--large cv-icon-button--edge-start cv-shell__menu-button"
        aria-label={text.openDrawer}
        aria-expanded={mobileOpen}
        aria-controls={mobileDrawerId}
        onclick={() => (mobileOpen = true)}
      >
        <Icon icon={classicIcon("mdi:menu")} />
      </button>
      <span class="cv-h6 cv-shell__title">{text.title} <small>{version}</small></span>
      {@render toolbarExtra?.()}
      <button
        type="button"
        class="cv-icon-button cv-icon-button--inherit cv-shell__action"
        aria-label={text.back}
        onclick={() => history.back()}
      >
        <Icon icon={classicIcon("mdi:chevron-left")} />
      </button>
      <button
        bind:this={moreButton}
        type="button"
        class="cv-icon-button cv-icon-button--inherit cv-icon-button--large cv-icon-button--edge-end"
        aria-label={text.more}
        aria-haspopup="menu"
        aria-expanded={moreOpen}
        onclick={() => (moreOpen = true)}
      >
        <Icon icon={classicIcon("mdi:dots-vertical")} />
      </button>
    </div>
  </header>

  {#snippet regionItems()}
    {#each regions as option (option.value)}
      <button
        type="button"
        class="cv-menu-item"
        role="menuitemradio"
        aria-checked={option.value === region}
        onclick={() => chooseRegion(option.value)}
      >
        <span class="cv-list-item-icon" aria-hidden="true"
          >{#if option.value === region}<Icon icon={classicIcon("mdi:check")} />{/if}</span
        >
        {option.label}
      </button>
    {/each}
  {/snippet}

  {#if hasRegions}
    <Menu
      bind:open={regionOpen}
      anchor={regionButton}
      ariaLabel={text.region}
      placement="below-end"
    >
      {@render regionItems()}
    </Menu>
  {/if}

  <Menu bind:open={moreOpen} anchor={moreButton} ariaLabel={text.more} placement="below-end">
    <a class="cv-menu-item" role="menuitem" href={settingsHref}>
      <span class="cv-list-item-icon" aria-hidden="true"
        ><Icon icon={classicIcon("mdi:cog")} /></span
      >
      {text.settings}
    </a>
    {#if hasRegions}
      <div class="cv-divider" role="separator"></div>
      <div class="cv-list-subheader cv-shell__menu-subheader" role="presentation">
        {text.region}
      </div>
      <div role="group" aria-label={text.region}>
        {@render regionItems()}
      </div>
    {/if}
  </Menu>

  <div class="cv-shell__drawer-desktop">
    <div class="cv-drawer-paper cv-drawer-paper--docked">
      {@render drawerContent("desktop")}
    </div>
  </div>

  <!-- The drawer paper stays mounted while closed, like MUI's keepMounted. -->
  <div class="cv-shell__drawer-mobile">
    {#if mobileOpen || dragOffset !== null}
      <div
        class="cv-backdrop"
        style:z-index="var(--cv-z-drawer)"
        style:opacity={backdropOpacity}
        style:animation={dragOffset === null ? undefined : "none"}
        aria-hidden="true"
        onclick={closeMobile}
      ></div>
    {:else}
      <div
        class="cv-shell__swipe-area"
        aria-hidden="true"
        ontouchstart={(event) => onTouchStart(event, true)}
        ontouchmove={onTouchMove}
        ontouchend={onTouchEnd}
        ontouchcancel={onTouchEnd}
      ></div>
    {/if}
    <div
      bind:this={mobilePaper}
      id={mobileDrawerId}
      class={[
        "cv-drawer-paper",
        "cv-drawer-paper--temporary",
        mobileOpen && "cv-drawer-paper--open"
      ]}
      style:transform={mobileTransform}
      style:transition={dragOffset === null ? undefined : "none"}
      role={mobileOpen ? "dialog" : undefined}
      aria-modal={mobileOpen ? "true" : undefined}
      aria-label={mobileOpen ? text.navigation : undefined}
      tabindex="-1"
      inert={!mobileOpen}
      ontouchstart={(event) => onTouchStart(event, false)}
      ontouchmove={onTouchMove}
      ontouchend={onTouchEnd}
      ontouchcancel={onTouchEnd}
    >
      {@render drawerContent("mobile")}
    </div>
  </div>

  <main
    bind:this={main}
    id={mainId}
    class={["cv-shell__main", navigationDimmed && "cv-shell__main--pending"]}
    aria-busy={navigationBusy ? "true" : undefined}
    tabindex="-1"
  >
    <div class="cv-shell__toolbar-spacer" id="back-to-top-anchor"></div>
    {@render beforeContent?.()}
    {@render children()}
  </main>
</div>

<ScrollTop label={text.scrollTop} />
<SnackbarHost queue={snackbars} />
