import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ViewerShell from "./viewer-shell.svelte";

const renderShell = (props: Record<string, unknown> = {}) =>
  render(ViewerShell, {
    drawerId: "test-drawer",
    navTitle: "Test Nav",
    ...props
  });

describe("ViewerShell", () => {
  it("renders a compact version badge with a 'v' prefix in the navbar", () => {
    renderShell({ siteVersion: "0.0.1" });

    const version = screen.getByTitle("Site version");
    expect(version.textContent).toContain("v0.0.1");
    // accessible label is announced separately from the compact value
    expect(version.textContent).toContain("Site version:");
  });

  it("keeps an existing 'v' prefix without doubling it", () => {
    renderShell({ siteVersion: "v1.2.3" });

    const version = screen.getByTitle("Site version");
    expect(version.textContent).toContain("v1.2.3");
    expect(version.textContent).not.toContain("vv1.2.3");
  });

  it("does not render the version badge when siteVersion is omitted", () => {
    renderShell({});

    expect(screen.queryByTitle("Site version")).toBeNull();
  });

  it("renders navBadge alongside the site version without dropping either", () => {
    renderShell({ siteVersion: "0.4.2", navBadge: "Profile" });

    expect(screen.getByTitle("Site version").textContent).toContain("v0.4.2");
    expect(screen.getByText("Profile")).toBeTruthy();
  });

  it("invokes navActions alongside the site version without dropping either", () => {
    let navActionsInvoked = false;
    renderShell({
      siteVersion: "0.4.2",
      navActions: () => {
        navActionsInvoked = true;
        return "Settings";
      }
    });

    expect(navActionsInvoked).toBe(true);
    expect(screen.getByTitle("Site version").textContent).toContain("v0.4.2");
  });

  it("renders the optional bottom-navigation snippet and reserves main clearance", () => {
    let navigationInvoked = false;
    renderShell({
      bottomNavigation: () => {
        navigationInvoked = true;
      }
    });

    expect(navigationInvoked).toBe(true);
    expect(
      document
        .querySelector("#test-drawer-main")
        ?.classList.contains("viewer-shell-main-with-bottom-navigation")
    ).toBe(true);
  });
});

it("lets icon-less sidebar labels span the icon column", () => {
  renderShell({
    sidebarItems: [
      { label: "With icon", href: "/a", icon: "mdi:home" },
      { label: "Without icon", href: "/b" }
    ]
  });

  const withIcon = screen.getByRole("link", { name: "With icon" }).lastElementChild;
  const withoutIcon = screen.getByRole("link", { name: "Without icon" }).lastElementChild;
  expect(withIcon?.className).not.toContain("col-span-2");
  expect(withoutIcon?.className).toContain("col-span-2");
});

it("exposes optional group metadata on section, enabled-link, and disabled-link rows", () => {
  renderShell({
    sidebarItems: [
      { type: "section", label: "Section", groupId: "test-group-a" },
      { label: "Enabled", href: "/enabled", groupId: "test-group-a" },
      { label: "Disabled", disabled: true, groupId: "test-group-b" },
      { label: "Ungrouped", href: "/ungrouped" }
    ]
  });

  const rowFor = (label: string): HTMLLIElement => {
    const row = screen.getByText(label).closest("li");
    if (!(row instanceof HTMLLIElement)) throw new Error(`Missing sidebar row: ${label}`);
    return row;
  };

  expect(rowFor("Section").getAttribute("data-sidebar-group")).toBe("test-group-a");
  expect(rowFor("Enabled").getAttribute("data-sidebar-group")).toBe("test-group-a");
  expect(rowFor("Disabled").getAttribute("data-sidebar-group")).toBe("test-group-b");
  expect(rowFor("Ungrouped").hasAttribute("data-sidebar-group")).toBe(false);
});

it("opens external sidebar links in a new window with an indicator and announced name", () => {
  renderShell({
    externalLinkLabel: "Opens in a new window",
    sidebarItems: [
      { label: "Internal", href: "/internal" },
      { label: "Other site", href: "https://other.example.test/", external: true }
    ]
  });

  const internal = screen.getByRole("link", { name: "Internal" });
  expect(internal.hasAttribute("target")).toBe(false);
  expect(internal.querySelectorAll("svg")).toHaveLength(0);

  const external = screen.getByRole("link", { name: "Other site (Opens in a new window)" });
  expect(external.getAttribute("href")).toBe("https://other.example.test/");
  expect(external.getAttribute("target")).toBe("_blank");
  expect(external.getAttribute("rel")).toBe("noopener noreferrer");
  // The indicator ships inline from the shared package, so it renders without an app registry.
  expect(external.querySelectorAll("svg")).toHaveLength(1);
});

it("keeps the visible label as the external link name when no external label is given", () => {
  renderShell({
    sidebarItems: [{ label: "Other site", href: "https://other.example.test/", external: true }]
  });

  expect(screen.getByRole("link", { name: "Other site" }).getAttribute("target")).toBe("_blank");
});

describe("collapsible desktop rail", () => {
  const railItems = [
    { label: "Home", href: "/", icon: "mdi:home", active: true },
    { type: "section" as const, label: "Library", groupId: "library" },
    { label: "Cards", href: "/cards", icon: "mdi:cards", groupId: "library" },
    { label: "Assets", icon: "mdi:cube", disabled: true },
    { label: "Other site", href: "https://other.example.test/", icon: "mdi:db", external: true }
  ];
  const rail = (): HTMLElement => document.getElementById("test-drawer-panel")!;
  let cookieWrites: string[] = [];

  beforeEach(() => {
    cookieWrites = [];
    vi.spyOn(document, "cookie", "set").mockImplementation((value: string) => {
      cookieWrites.push(value);
    });
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: true, media: query }));
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("renders no rail toggle without the desktop rail", () => {
    renderShell({ sidebarItems: railItems });

    expect(screen.queryByRole("button", { name: "Collapse navigation" })).toBeNull();
    expect(rail().hasAttribute("data-collapsed")).toBe(false);
  });

  it("toggles the rail, its aria state, and the saved cookie", async () => {
    renderShell({
      desktopRailOpen: true,
      sidebarItems: railItems,
      sidebarCollapsedCookieName: "test_site_sidebar_collapsed",
      collapseSidebarLabel: "Collapse",
      expandSidebarLabel: "Expand"
    });

    const toggle = screen.getByRole("button", { name: "Collapse" });
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("aria-controls")).toBe("test-drawer-panel");
    expect(rail().className).toContain("xl:w-68");

    await fireEvent.click(toggle);

    expect(toggle.getAttribute("aria-label")).toBe("Expand");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(rail().hasAttribute("data-collapsed")).toBe(true);
    expect(rail().className).toContain("xl:w-16");
    expect(cookieWrites).toEqual([
      "test_site_sidebar_collapsed=1; Path=/; Max-Age=31536000; SameSite=Lax"
    ]);

    await fireEvent.click(toggle);

    expect(toggle.getAttribute("aria-label")).toBe("Collapse");
    expect(rail().hasAttribute("data-collapsed")).toBe(false);
    expect(cookieWrites.at(-1)).toBe(
      "test_site_sidebar_collapsed=0; Path=/; Max-Age=31536000; SameSite=Lax"
    );
  });

  it("keeps the toggle in memory when no cookie name is given", async () => {
    renderShell({ desktopRailOpen: true, sidebarItems: railItems });

    await fireEvent.click(screen.getByRole("button", { name: "Collapse navigation" }));

    expect(screen.getByRole("button", { name: "Expand navigation" })).toBeTruthy();
    expect(cookieWrites).toEqual([]);
  });

  it("keeps labels as accessible names and turns sections into dividers when collapsed", () => {
    renderShell({
      desktopRailOpen: true,
      sidebarCollapsed: true,
      sidebarItems: railItems,
      externalLinkLabel: "Opens in a new window"
    });

    const home = screen.getByRole("link", { name: "Home" });
    expect(home.getAttribute("aria-current")).toBe("page");
    expect(home.className).toContain("active");
    expect(rail().hasAttribute("data-collapsed")).toBe(true);
    expect(screen.getByText("Home").className).toContain("viewer-shell-rail-fade");
    expect(screen.getByRole("link", { name: "Cards" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Assets" }).hasAttribute("disabled")).toBe(true);

    const external = screen.getByRole("link", { name: "Other site (Opens in a new window)" });
    expect(external.querySelector("svg:last-of-type")?.getAttribute("class")).toContain(
      "viewer-shell-rail-fade"
    );

    const section = screen.getByText("Library").closest("li")!;
    expect(section.getAttribute("data-sidebar-group")).toBe("library");
    expect(screen.getByText("Library").className).toContain("viewer-shell-rail-fade");
    const divider = section.querySelector(".viewer-shell-rail-divider");
    expect(divider?.getAttribute("aria-hidden")).toBe("true");
    expect(rail().querySelectorAll(".viewer-shell-rail-divider")).toHaveLength(1);
  });

  it("keeps the same row and section geometry when the rail collapses", () => {
    const rowClasses = () =>
      [...rail().querySelectorAll("ul > li, ul > li > a, ul > li > button, .menu-title")].map(
        (element) => element.getAttribute("class")
      );

    renderShell({ desktopRailOpen: true, sidebarCollapsed: false, sidebarItems: railItems });
    expect(rail().hasAttribute("data-collapsed")).toBe(false);
    const expanded = rowClasses();
    cleanup();

    renderShell({ desktopRailOpen: true, sidebarCollapsed: true, sidebarItems: railItems });
    expect(rowClasses()).toEqual(expanded);
  });

  const tip = () => document.querySelector<HTMLElement>(".viewer-shell-rail-tip");
  const tipText = () => tip()?.textContent?.trim();

  it("shows the label beside a collapsed item on hover and keyboard focus", async () => {
    vi.useFakeTimers();
    try {
      renderShell({ desktopRailOpen: true, sidebarCollapsed: true, sidebarItems: railItems });
      const cards = screen.getByRole("link", { name: "Cards" });
      const cardsRow = cards.closest("li")!;

      await fireEvent.pointerEnter(cardsRow);
      expect(tipText()).toBe("Cards");
      expect(tip()?.getAttribute("aria-hidden")).toBe("true");

      // The label stays while the pointer crosses onto it, then hides after leaving.
      await fireEvent.pointerLeave(cardsRow);
      await fireEvent.pointerEnter(tip()!);
      await vi.advanceTimersByTimeAsync(500);
      expect(tipText()).toBe("Cards");
      await fireEvent.pointerLeave(tip()!);
      await vi.advanceTimersByTimeAsync(500);
      expect(tip()).toBeNull();

      await fireEvent.focusIn(cards);
      expect(tipText()).toBe("Cards");
      await fireEvent.scroll(rail().parentElement!);
      expect(tipText()).toBe("Cards");
      await fireEvent.keyDown(window, { key: "Escape" });
      expect(tip()).toBeNull();

      await fireEvent.pointerEnter(screen.getByRole("button", { name: "Assets" }).closest("li")!);
      expect(tipText()).toBe("Assets");
    } finally {
      vi.useRealTimers();
    }
  });

  it("falls back from hover to focus and back", async () => {
    vi.useFakeTimers();
    try {
      renderShell({ desktopRailOpen: true, sidebarCollapsed: true, sidebarItems: railItems });
      const cards = screen.getByRole("link", { name: "Cards" });
      const homeRow = screen.getByRole("link", { name: "Home" }).closest("li")!;

      await fireEvent.focusIn(cards);
      await fireEvent.pointerEnter(homeRow);
      expect(tipText()).toBe("Home");

      await fireEvent.pointerLeave(homeRow);
      await vi.advanceTimersByTimeAsync(500);
      expect(tipText()).toBe("Cards");

      await fireEvent.pointerEnter(homeRow);
      await fireEvent.focusOut(cards);
      expect(tipText()).toBe("Home");
    } finally {
      vi.useRealTimers();
    }
  });

  it("hides the label when its item leaves the page or the rail breakpoint stops matching", async () => {
    let wide = true;
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: wide, media: query }));
    renderShell({ desktopRailOpen: true, sidebarCollapsed: true, sidebarItems: railItems });
    const cards = screen.getByRole("link", { name: "Cards" });

    await fireEvent.focusIn(cards);
    expect(tipText()).toBe("Cards");
    wide = false;
    await fireEvent(window, new Event("resize"));
    expect(tip()).toBeNull();

    wide = true;
    await fireEvent.focusIn(cards);
    cards.closest("li")!.remove();
    await fireEvent.scroll(rail().parentElement!);
    expect(tip()).toBeNull();
  });

  it("shows the expand label on a still-focused toggle right after collapsing", async () => {
    renderShell({ desktopRailOpen: true, sidebarItems: railItems });
    const toggle = screen.getByRole("button", { name: "Collapse navigation" });

    await fireEvent.focus(toggle);
    expect(tip()).toBeNull();
    await fireEvent.click(toggle);
    await tick();

    expect(tipText()).toBe("Expand navigation");
    await fireEvent.blur(toggle);
    expect(tip()).toBeNull();
  });

  it("shows the first letter of a link without an icon in the collapsed rail", () => {
    renderShell({
      desktopRailOpen: true,
      sidebarCollapsed: true,
      sidebarItems: [
        { label: "éclair", href: "/eclair" },
        { label: "Soon", disabled: true }
      ]
    });

    const link = screen.getByRole("link", { name: "éclair" });
    const initial = link.querySelector(".viewer-shell-rail-initial");
    expect(initial?.textContent).toBe("É");
    expect(initial?.getAttribute("aria-hidden")).toBe("true");
    expect(
      screen.getByRole("button", { name: "Soon" }).querySelector(".viewer-shell-rail-initial")
        ?.textContent
    ).toBe("S");
  });

  it("shows no letter mark while the rail is expanded", () => {
    renderShell({ desktopRailOpen: true, sidebarItems: [{ label: "Plain", href: "/plain" }] });

    expect(document.querySelector(".viewer-shell-rail-initial")).toBeNull();
  });

  it("shows no label tooltip while the rail is expanded or below the rail breakpoint", async () => {
    renderShell({ desktopRailOpen: true, sidebarItems: railItems });
    await fireEvent.pointerEnter(screen.getByRole("link", { name: "Cards" }).closest("li")!);
    expect(document.querySelector(".viewer-shell-rail-tip")).toBeNull();
    cleanup();

    vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query }));
    renderShell({ desktopRailOpen: true, sidebarCollapsed: true, sidebarItems: railItems });
    await fireEvent.pointerEnter(screen.getByRole("link", { name: "Cards" }).closest("li")!);
    expect(document.querySelector(".viewer-shell-rail-tip")).toBeNull();
  });

  it("shows the full rail while forced open without changing the saved choice", () => {
    renderShell({
      desktopRailOpen: true,
      sidebarCollapsed: true,
      forceSidebarExpanded: true,
      sidebarItems: railItems
    });

    expect(rail().hasAttribute("data-collapsed")).toBe(false);
    expect(screen.getByText("Home").className).not.toContain("xl:sr-only");
    expect(screen.getByRole("button", { name: "Collapse navigation" })).toBeTruthy();
    expect(cookieWrites).toEqual([]);
  });

  it("places the label on the inline-end side of the rail in RTL", async () => {
    document.documentElement.setAttribute("dir", "rtl");
    try {
      renderShell({ desktopRailOpen: true, sidebarCollapsed: true, sidebarItems: railItems });
      const row = screen.getByRole("link", { name: "Cards" }).closest("li")!;
      vi.spyOn(row, "getBoundingClientRect").mockReturnValue(new DOMRect(900, 100, 64, 44));
      vi.spyOn(window, "getComputedStyle").mockReturnValue({
        direction: "rtl"
      } as CSSStyleDeclaration);

      await fireEvent.pointerEnter(row);

      const tip = document.querySelector<HTMLElement>(".viewer-shell-rail-tip")!;
      expect(tip.style.top).toBe("122px");
      expect(tip.style.insetInlineStart).toBe(`${window.innerWidth - 900 + 8}px`);
    } finally {
      document.documentElement.removeAttribute("dir");
    }
  });
});
