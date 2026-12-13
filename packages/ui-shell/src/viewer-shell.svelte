<script lang="ts">
  import Icon from "@iconify/svelte";
  import { tick, type Snippet } from "svelte";
  import BrandLockup from "./brand-lockup.svelte";
  import NavigationProgress from "./navigation-progress.svelte";
  import { chevronDoubleLeftIcon, openInNewIcon } from "./icons";
  import { buildSidebarCollapsedCookie } from "./sidebar-rail";
  import type { SidebarItem } from "./viewer-shell.types";

  type Props = {
    drawerId: string;
    navTitle: string;
    navBadge?: string;
    navActions?: Snippet;
    bottomNavigation?: Snippet;
    siteVersion?: string;
    desktopRailOpen?: boolean;
    /**
     * Shows the desktop rail as icons only (`xl` and up, with `desktopRailOpen`).
     * Pass the server-read cookie value so the first render has the final width, or, when the
     * server does not read cookies, let the head script set `SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE`
     * (`./sidebar-rail`) and pass the browser-read value after mount.
     */
    sidebarCollapsed?: boolean;
    /** Cookie the rail toggle writes; without it the choice lasts for this page only. */
    sidebarCollapsedCookieName?: string;
    /** Shows the full rail without changing the saved choice, e.g. while a tour points at it. */
    forceSidebarExpanded?: boolean;
    collapseSidebarLabel?: string;
    expandSidebarLabel?: string;
    skipToMainLabel?: string;
    openSidebarLabel?: string;
    closeSidebarLabel?: string;
    sidebarLabel?: string;
    sidebarItems?: SidebarItem[];
    /** Appended to the accessible name of external sidebar links, e.g. "Opens in a new window". */
    externalLinkLabel?: string;
    showTitle?: boolean;
    title?: string;
    titleBadge?: string;
    /** Width cap for the centered navbar row and main content column. */
    mainWidthClass?: string;
    /** True while a navigation is pending; drives the shared progress feedback. */
    navigating?: boolean;
    navigationLoadingLabel?: string;
    children?: Snippet;
  };

  let {
    drawerId,
    navTitle,
    navBadge,
    navActions,
    bottomNavigation,
    siteVersion,
    desktopRailOpen = false,
    sidebarCollapsed = $bindable(false),
    sidebarCollapsedCookieName,
    forceSidebarExpanded = false,
    collapseSidebarLabel = "Collapse navigation",
    expandSidebarLabel = "Expand navigation",
    skipToMainLabel = "Skip to main content",
    openSidebarLabel = "Open navigation",
    closeSidebarLabel = "Close navigation",
    sidebarLabel = "Navigation",
    sidebarItems = [],
    externalLinkLabel = "",
    showTitle = true,
    title = "Sekai Viewer",
    titleBadge = "reborn",
    mainWidthClass = "max-w-384",
    navigating = false,
    navigationLoadingLabel = "Loading page",
    children
  }: Props = $props();

  let sidebarOpen = $state(false);
  let navigationBusy = $state(false);
  let navigationDimmed = $state(false);
  const sidebarPanelId = $derived(`${drawerId}-panel`);
  const mainId = $derived(`${drawerId}-main`);

  const siteVersionDisplay = $derived(
    siteVersion ? (siteVersion.startsWith("v") ? siteVersion : `v${siteVersion}`) : ""
  );

  // Collapsing only changes the `xl` rail; the overlay drawer always shows labels.
  const DESKTOP_RAIL_QUERY = "(min-width: 1280px)";
  const railCollapsed = $derived(desktopRailOpen && sidebarCollapsed && !forceSidebarExpanded);
  // The rail scrolls, which clips CSS tooltips, so one fixed label floats beside it.
  type RailTipSource = { target: HTMLElement; label: string };
  const RAIL_TIP_HIDE_DELAY_MS = 120;
  let railTip = $state<{ label: string; top: number; inlineStart: number } | null>(null);
  // Hover and focus are tracked apart so ending one falls back to the other.
  let hoverTipSource: RailTipSource | null = null;
  let focusTipSource: RailTipSource | null = null;
  let hoverTipTimer: ReturnType<typeof setTimeout> | undefined;

  const railTipAllowed = (): boolean =>
    railCollapsed &&
    (typeof window.matchMedia !== "function" || window.matchMedia(DESKTOP_RAIL_QUERY).matches);

  const updateRailTip = (): void => {
    const source = [hoverTipSource, focusTipSource].find((item) => item?.target.isConnected);
    if (!source || !railTipAllowed()) {
      railTip = null;
      return;
    }
    const rect = source.target.getBoundingClientRect();
    const rtl = getComputedStyle(source.target).direction === "rtl";
    railTip = {
      label: source.label,
      top: rect.top + rect.height / 2,
      inlineStart: (rtl ? window.innerWidth - rect.left : rect.right) + 8
    };
  };

  const cancelHoverTipHide = (): void => {
    clearTimeout(hoverTipTimer);
    hoverTipTimer = undefined;
  };

  const startRailTipHover = (event: Event, label: string): void => {
    cancelHoverTipHide();
    hoverTipSource = { target: event.currentTarget as HTMLElement, label };
    updateRailTip();
  };

  const endRailTipHover = (): void => {
    hoverTipSource = null;
    updateRailTip();
  };

  // A short delay lets the pointer move onto the label without losing it.
  const scheduleRailTipHoverEnd = (): void => {
    cancelHoverTipHide();
    hoverTipTimer = setTimeout(endRailTipHover, RAIL_TIP_HIDE_DELAY_MS);
  };

  const startRailTipFocus = (event: Event, label: string): void => {
    focusTipSource = { target: event.currentTarget as HTMLElement, label };
    updateRailTip();
  };

  const endRailTipFocus = (): void => {
    focusTipSource = null;
    updateRailTip();
  };

  const dismissRailTip = (): void => {
    cancelHoverTipHide();
    hoverTipSource = null;
    focusTipSource = null;
    railTip = null;
  };

  const toggleSidebarCollapsed = (): void => {
    sidebarCollapsed = !railCollapsed;
    if (sidebarCollapsedCookieName) {
      document.cookie = buildSidebarCollapsedCookie(sidebarCollapsedCookieName, sidebarCollapsed);
    }
  };

  // Re-place or hide the label once the rail state renders, e.g. show "Expand"
  // on a still-focused toggle right after collapsing.
  $effect(() => {
    if (!railCollapsed) railTip = null;
    void tick().then(updateRailTip);
  });

  $effect(() => cancelHoverTipHide);

  // An item without an icon shows its first letter, so the collapsed slot is never empty.
  const railInitial = (label: string): string => {
    const [first] = new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(
      label.trim()
    );
    return first?.segment.toLocaleUpperCase() ?? "";
  };
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === "Escape") dismissRailTip();
  }}
  onresize={updateRailTip}
/>

<a class="viewer-shell-skip" href={`#${mainId}`}>{skipToMainLabel}</a>

<NavigationProgress
  active={navigating}
  label={navigationLoadingLabel}
  bind:busy={navigationBusy}
  bind:dimmed={navigationDimmed}
/>

<div class:xl:drawer-open={desktopRailOpen} class="drawer min-h-dvh">
  <input
    id={drawerId}
    type="checkbox"
    class="drawer-toggle"
    bind:checked={sidebarOpen}
    aria-hidden="true"
    tabindex="-1"
  />

  <div class="drawer-content bg-base-200">
    <header
      class="viewer-shell-nav sticky top-3 z-40 mx-3 mt-3 isolate overflow-visible rounded-full border px-2 lg:top-4 lg:mx-6 lg:mt-4"
    >
      <div class={`navbar relative z-10 mx-auto min-h-14 w-full ${mainWidthClass} px-2`}>
        <!-- Below sm the end actions keep their width and the title shrinks into what is left. -->
        <div class="navbar-start max-sm:w-auto">
          <button
            type="button"
            class={`btn btn-ghost btn-circle size-11! min-h-11! ${desktopRailOpen ? "xl:hidden" : ""}`}
            aria-label={openSidebarLabel}
            aria-controls={sidebarPanelId}
            aria-expanded={sidebarOpen}
            onclick={() => {
              sidebarOpen = true;
            }}
          >
            <Icon icon="mdi:menu" class="size-5" aria-hidden="true" />
          </button>
          <span
            class="hidden text-xs font-semibold tracking-[0.16em] text-base-content/55 uppercase lg:inline"
          >
            {navTitle}
          </span>
        </div>
        <div
          class="navbar-center lg:hidden max-sm:min-w-0 max-sm:flex-1 max-sm:justify-center max-sm:px-1"
        >
          <span
            class="max-w-28 truncate text-xs font-semibold tracking-wide sm:max-w-none sm:text-sm"
          >
            {navTitle}
          </span>
        </div>
        <div class="navbar-end gap-2 max-sm:w-auto">
          {#if siteVersion}
            <span
              class="badge badge-outline badge-sm font-medium text-base-content/60"
              title="Site version"
            >
              <span class="sr-only">Site version: </span>{siteVersionDisplay}
            </span>
          {/if}
          {#if navActions}
            {@render navActions()}
          {:else if navBadge}
            <span class="badge badge-outline">{navBadge}</span>
          {/if}
        </div>
      </div>
    </header>

    <main
      id={mainId}
      tabindex="-1"
      aria-busy={navigationBusy ? "true" : undefined}
      class:viewer-shell-main-pending={navigationDimmed}
      class:viewer-shell-main-with-bottom-navigation={bottomNavigation}
      class={`viewer-shell-main mx-auto w-full ${mainWidthClass} px-3 pb-8 pt-6 md:px-6 lg:px-8`}
    >
      {#if showTitle}
        <section class="py-12 text-center">
          <BrandLockup heading={true} {title} badge={titleBadge} />
        </section>
      {/if}

      {@render children?.()}
    </main>
  </div>

  <div class={`drawer-side z-50 ${desktopRailOpen ? "xl:z-30" : ""}`} onscroll={updateRailTip}>
    <button
      type="button"
      aria-label={closeSidebarLabel}
      class={`drawer-overlay ${desktopRailOpen ? "xl:hidden" : ""}`}
      onclick={() => {
        sidebarOpen = false;
      }}
    ></button>
    <nav
      id={sidebarPanelId}
      aria-label={sidebarLabel}
      class={`viewer-shell-rail menu min-h-full w-72 bg-base-100 p-4 ${desktopRailOpen ? `xl:border-e xl:border-base-content/10 xl:px-2 xl:py-5 ${railCollapsed ? "xl:w-16" : "xl:w-68"}` : ""}`}
      data-collapsed={railCollapsed ? "" : undefined}
    >
      <div class="relative mb-2 flex w-full min-w-0 items-center justify-end py-1">
        <span
          class="viewer-shell-rail-fade pointer-events-none absolute start-2 top-1/2 -translate-y-1/2 text-sm font-semibold"
          >{sidebarLabel}</span
        >
        {#if desktopRailOpen}
          <button
            type="button"
            class="btn btn-ghost btn-sm btn-circle hidden size-11! min-h-11! xl:inline-flex"
            aria-label={railCollapsed ? expandSidebarLabel : collapseSidebarLabel}
            aria-controls={sidebarPanelId}
            aria-expanded={!railCollapsed}
            onclick={toggleSidebarCollapsed}
            onpointerenter={(event) => startRailTipHover(event, expandSidebarLabel)}
            onpointerleave={scheduleRailTipHoverEnd}
            onfocus={(event) => startRailTipFocus(event, expandSidebarLabel)}
            onblur={endRailTipFocus}
          >
            <Icon
              icon={chevronDoubleLeftIcon}
              class={`size-5 ${railCollapsed ? "ltr:-scale-x-100" : "rtl:-scale-x-100"}`}
              aria-hidden="true"
            />
          </button>
        {/if}
        <button
          type="button"
          class={`btn btn-ghost btn-sm btn-circle size-11! min-h-11! ${desktopRailOpen ? "xl:hidden" : ""}`}
          aria-label={closeSidebarLabel}
          aria-controls={sidebarPanelId}
          onclick={() => {
            sidebarOpen = false;
          }}
        >
          <Icon icon="mdi:close" class="size-5" aria-hidden="true" />
        </button>
      </div>
      <ul class="w-full min-w-0">
        {#each sidebarItems as item (`${item.type ?? "link"}:${item.label}`)}
          {#if item.type === "section"}
            <li class="px-2 pt-2 first:pt-0" data-sidebar-group={item.groupId}>
              <div class="menu-title pointer-events-none relative px-0 py-0.5 select-none">
                <span class="viewer-shell-rail-fade">{item.label}</span>
                {#if desktopRailOpen}
                  <span
                    class="viewer-shell-rail-divider hidden h-px! min-h-0! rounded-none! bg-base-content/10 p-0! xl:block"
                    aria-hidden="true"
                  ></span>
                {/if}
              </div>
            </li>
          {:else if item.href && !item.disabled}
            <li
              data-sidebar-group={item.groupId}
              onpointerenter={(event) => startRailTipHover(event, item.label)}
              onpointerleave={scheduleRailTipHoverEnd}
              onfocusin={(event) => startRailTipFocus(event, item.label)}
              onfocusout={endRailTipFocus}
            >
              <a
                href={item.href}
                target={item.external ? "_blank" : undefined}
                rel={item.external ? "noopener noreferrer" : undefined}
                aria-label={item.external && externalLinkLabel
                  ? `${item.label} (${externalLinkLabel})`
                  : undefined}
                aria-current={item.active ? "page" : undefined}
                class={`grid ${item.external ? "grid-cols-[1.25rem_minmax(0,1fr)_auto]" : "grid-cols-[1.25rem_minmax(0,1fr)]"} items-center gap-3 ${item.active ? "active" : ""}`}
                onclick={() => {
                  sidebarOpen = false;
                }}
              >
                {#if item.icon}
                  <span class="grid size-5 shrink-0 place-items-center">
                    <Icon icon={item.icon} class="size-4 shrink-0" aria-hidden="true" />
                  </span>
                {:else if railCollapsed}
                  <span
                    class="viewer-shell-rail-initial hidden size-5 shrink-0 place-items-center text-sm font-semibold xl:grid"
                    aria-hidden="true">{railInitial(item.label)}</span
                  >
                {/if}
                <span class={`viewer-shell-rail-fade ${item.icon ? "" : "col-span-2"}`}
                  >{item.label}</span
                >
                {#if item.external}
                  <Icon
                    icon={openInNewIcon}
                    class="viewer-shell-rail-fade size-4 shrink-0 opacity-60"
                    aria-hidden="true"
                  />
                {/if}
              </a>
            </li>
          {:else}
            <!-- Disabled buttons get no pointer events, so the row shows the label. -->
            <li
              data-sidebar-group={item.groupId}
              onpointerenter={(event) => startRailTipHover(event, item.label)}
              onpointerleave={scheduleRailTipHoverEnd}
            >
              <button
                type="button"
                disabled
                class="grid min-h-11 w-full grid-cols-[1.25rem_minmax(0,1fr)] items-center gap-3 opacity-45"
              >
                {#if item.icon}
                  <span class="grid size-5 shrink-0 place-items-center">
                    <Icon icon={item.icon} class="size-4 shrink-0" aria-hidden="true" />
                  </span>
                {:else if railCollapsed}
                  <span
                    class="viewer-shell-rail-initial hidden size-5 shrink-0 place-items-center text-sm font-semibold xl:grid"
                    aria-hidden="true">{railInitial(item.label)}</span
                  >
                {/if}
                <span class={`viewer-shell-rail-fade ${item.icon ? "" : "col-span-2"}`}
                  >{item.label}</span
                >
              </button>
            </li>
          {/if}
        {/each}
      </ul>
    </nav>
  </div>
</div>

{#if railTip && railCollapsed}
  <div
    class="viewer-shell-rail-tip fixed z-50 max-w-64 -translate-y-1/2 rounded-field bg-neutral px-2 py-1 text-sm text-neutral-content shadow-sm"
    style:top={`${railTip.top}px`}
    style:inset-inline-start={`${railTip.inlineStart}px`}
    aria-hidden="true"
    onpointerenter={cancelHoverTipHide}
    onpointerleave={scheduleRailTipHoverEnd}
  >
    {railTip.label}
  </div>
{/if}

{#if bottomNavigation}
  {@render bottomNavigation()}
{/if}

<style>
  .viewer-shell-skip {
    position: fixed;
    top: 0.75rem;
    left: 0.75rem;
    z-index: 100;
    transform: translateY(-160%);
    border-radius: 9999px;
    background: var(--color-primary);
    color: var(--color-primary-content);
    padding: 0.625rem 1rem;
    font-size: 0.875rem;
    font-weight: 700;
    transition: transform 150ms ease-out;
  }

  .viewer-shell-skip:focus-visible,
  .viewer-shell-main:focus-visible {
    outline: 3px solid var(--archive-accent-on-surface);
    outline-offset: 4px;
  }

  .viewer-shell-skip:focus-visible {
    transform: translateY(0);
    outline-color: var(--color-primary-content);
    outline-offset: 2px;
  }

  .viewer-shell-nav {
    background: color-mix(in oklab, var(--color-base-100) 92%, transparent);
    border-color: color-mix(in oklab, var(--color-base-content) 12%, transparent);
    box-shadow: 0 4px 14px color-mix(in oklab, var(--color-base-content) 7%, transparent);
  }

  /* Frosted glass: the page shows through a lighter tint, and the edge reads as glass
     through a light rim, a top highlight, a faint bottom edge, and a hairline outline. */
  @supports (backdrop-filter: blur(1px)) {
    .viewer-shell-nav {
      background: color-mix(in oklab, var(--color-base-100) 62%, transparent);
      border-color: color-mix(in oklab, var(--color-base-100) 75%, transparent);
      box-shadow:
        inset 0 1px 0 color-mix(in oklab, var(--color-base-100) 90%, transparent),
        inset 0 -1px 0 color-mix(in oklab, var(--color-base-content) 6%, transparent),
        0 0 0 1px color-mix(in oklab, var(--color-base-content) 8%, transparent),
        0 6px 20px color-mix(in oklab, var(--color-base-content) 9%, transparent);
      backdrop-filter: blur(16px) saturate(160%);
      -webkit-backdrop-filter: blur(16px) saturate(160%);
    }

    /* On a dark base the rim and highlight come from the light foreground instead. */
    :global(:root.dark) .viewer-shell-nav {
      border-color: color-mix(in oklab, var(--color-base-content) 16%, transparent);
      box-shadow:
        inset 0 1px 0 color-mix(in oklab, var(--color-base-content) 18%, transparent),
        inset 0 -1px 0 color-mix(in oklab, var(--color-base-100) 40%, transparent),
        0 0 0 1px color-mix(in oklab, var(--color-base-100) 50%, transparent),
        0 6px 20px color-mix(in oklab, var(--color-base-300) 70%, transparent);
    }
  }

  /* The outgoing page fades back while a slow navigation is still pending. */
  .viewer-shell-main {
    transition: opacity 180ms cubic-bezier(0.22, 1, 0.36, 1);
  }

  .viewer-shell-main-pending {
    opacity: 0.6;
  }

  .viewer-shell-rail {
    background: color-mix(in oklab, var(--color-base-100) 96%, var(--color-base-200));
  }

  /* Collapsing only narrows the rail (daisyUI animates its width): rows keep their
     height and icons keep their place, while labels stay on one line, are clipped
     by the narrowing rail, and fade out. Section titles give way to a divider in
     the same slot, so nothing moves vertically. */
  @media (width >= 1280px) {
    .viewer-shell-rail {
      overflow-x: hidden;
    }

    /* Rows stay as wide as the rail; the one-line labels must not stretch them. */
    .viewer-shell-rail li,
    .viewer-shell-rail li > a,
    .viewer-shell-rail li > button {
      min-width: 0;
    }

    /* 14px puts the 20px icon slot at the centre of the 64px collapsed rail; the
       collapsed row drops its end padding so it fits the rail instead of overflowing it. */
    .viewer-shell-rail li > a,
    .viewer-shell-rail li > button {
      overflow: hidden;
      padding-inline-start: 14px;
    }

    .viewer-shell-rail[data-collapsed] li > a,
    .viewer-shell-rail[data-collapsed] li > button {
      padding-inline-end: 0;
    }

    .viewer-shell-rail-fade {
      white-space: nowrap;
      transition: opacity 150ms ease-out;
    }

    .viewer-shell-rail[data-collapsed] .viewer-shell-rail-fade {
      opacity: 0;
    }

    /* A short line under the icon column, anchored to the start edge like the
       icons (the section box can be wider than the rail in some browsers). The
       icon slot starts 14px into the row and is 20px wide; the line overhangs it
       by 2px on each side. */
    .viewer-shell-rail-divider {
      position: absolute;
      inset-inline-start: 4px;
      width: 1.5rem;
      top: 50%;
      opacity: 0;
      transition: opacity 150ms ease-out;
    }

    .viewer-shell-rail[data-collapsed] .viewer-shell-rail-divider {
      opacity: 1;
    }
  }

  /* A saved collapsed rail, marked on the root before first paint (`SIDEBAR_COLLAPSED_ROOT_ATTRIBUTE`),
     keeps the collapsed width (`xl:w-16 xl:px-2`) with its contents hidden until the shell
     renders the saved state, so the page never shifts. Without the mark nothing changes. */
  @media (min-width: 80rem) {
    :global(html[data-sidebar-collapsed]) .viewer-shell-rail:not([data-collapsed]) {
      width: 4rem;
      padding-inline: 0.5rem;
      overflow: hidden;
    }

    :global(html[data-sidebar-collapsed]) .viewer-shell-rail:not([data-collapsed]) > :global(*) {
      visibility: hidden;
    }
  }

  :global([data-low-motion]) .viewer-shell-nav {
    background: color-mix(in oklab, var(--color-base-100) 92%, transparent);
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  @media (prefers-reduced-motion: reduce) {
    .viewer-shell-nav {
      background: color-mix(in oklab, var(--color-base-100) 92%, transparent);
      backdrop-filter: none;
      -webkit-backdrop-filter: none;
    }

    .viewer-shell-skip,
    .viewer-shell-main,
    .viewer-shell-rail-fade,
    .viewer-shell-rail-divider {
      transition: none;
    }
  }

  /* The drawer keeps its slide; low-motion only drops the rail width change. */
  :global([data-low-motion]) .viewer-shell-rail {
    transition-property: translate;
  }

  :global([data-low-motion]) .viewer-shell-rail-fade,
  :global([data-low-motion]) .viewer-shell-rail-divider {
    transition: none;
  }

  :global([data-low-motion]) .viewer-shell-skip,
  :global([data-low-motion]) .viewer-shell-main {
    transition: none;
  }
</style>
