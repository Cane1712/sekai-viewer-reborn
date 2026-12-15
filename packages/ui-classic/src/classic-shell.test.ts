import { cleanup, fireEvent, render, screen, within } from "@testing-library/svelte";
import { createRawSnippet, tick } from "svelte";
import { afterEach, describe, expect, it, vi } from "vitest";
import ClassicShell from "./ClassicShell.svelte";

const children = createRawSnippet(() => ({ render: () => "<p>Page</p>" }));
const regions = [
  { value: "jp", label: "Japanese" },
  { value: "en", label: "English" }
];

afterEach(() => cleanup());

describe("ClassicShell region menu", () => {
  it("is left out without regions", () => {
    render(ClassicShell, { nav: [], settingsHref: "/settings", children });
    expect(screen.queryByRole("button", { name: "Server Region" })).toBeNull();
  });

  it("renders closed, checks the current region and reports a new choice", async () => {
    const onregionchange = vi.fn();
    render(ClassicShell, {
      nav: [],
      settingsHref: "/settings",
      regions,
      region: "jp",
      onregionchange,
      children
    });

    const button = screen.getByRole("button", { name: "Server Region" });
    expect(button.getAttribute("aria-expanded")).toBe("false");
    expect(screen.queryByRole("menu", { name: "Server Region" })).toBeNull();

    await fireEvent.click(button);
    const menu = screen.getByRole("menu", { name: "Server Region" });
    const items = within(menu).getAllByRole("menuitemradio");
    expect(
      items.map((item) => [item.textContent?.trim(), item.getAttribute("aria-checked")])
    ).toEqual([
      ["Japanese", "true"],
      ["English", "false"]
    ]);

    await fireEvent.click(items[0]);
    expect(onregionchange).not.toHaveBeenCalled();
    await fireEvent.click(button);
    await fireEvent.click(
      within(screen.getByRole("menu", { name: "Server Region" })).getByRole("menuitemradio", {
        name: "English"
      })
    );
    expect(onregionchange).toHaveBeenCalledWith("en");
    expect(screen.queryByRole("menu", { name: "Server Region" })).toBeNull();
  });

  it("lists the regions in the mobile more menu", async () => {
    render(ClassicShell, {
      nav: [],
      settingsHref: "/settings",
      regions,
      region: "en",
      onregionchange: vi.fn(),
      children
    });

    await fireEvent.click(screen.getByRole("button", { name: "More" }));
    const group = within(screen.getByRole("menu", { name: "More" })).getByRole("group", {
      name: "Server Region"
    });
    expect(
      within(group)
        .getAllByRole("menuitemradio")
        .map((item) => item.getAttribute("aria-checked"))
    ).toEqual(["false", "true"]);
  });
});

const nav = [
  {
    id: "community" as const,
    label: "Community",
    items: [
      {
        id: "mission",
        label: "Missions",
        icon: "mdi:clipboard-text",
        active: true,
        disabled: false,
        children: [
          {
            id: "mission.all",
            label: "All missions",
            href: "/missions/jp?family=all",
            active: true,
            disabled: false
          }
        ]
      }
    ]
  }
];

describe("ClassicShell drawer", () => {
  it("shows a nested destination's first letter, as it has no icon", () => {
    render(ClassicShell, { nav, settingsHref: "/settings", drawerOpen: false, children });
    const link = document.querySelector(".cv-shell__drawer-desktop a[aria-current='page']");
    expect(link?.querySelector(".cv-shell__nav-initial")?.textContent).toBe("A");
    expect(link?.getAttribute("title")).toBe("All missions");
  });

  it("writes the drawer cookie on the shared domain and removes the host-only one", async () => {
    const written: string[] = [];
    vi.spyOn(document, "cookie", "set").mockImplementation((value: string) => {
      written.push(value);
    });
    render(ClassicShell, {
      nav,
      settingsHref: "/settings",
      sharedCookieDomain: location.hostname,
      children
    });
    await fireEvent.click(screen.getByRole("button", { name: "Close drawer" }));
    expect(written).toEqual([
      "sekai_drawer_open=; Path=/; Max-Age=0; SameSite=Lax",
      `sekai_drawer_open=0; Path=/; Max-Age=31536000; SameSite=Lax; Domain=${location.hostname}`
    ]);
  });

  it("keeps host-only cookies when the shared domain does not cover the host", async () => {
    const written: string[] = [];
    vi.spyOn(document, "cookie", "set").mockImplementation((value: string) => {
      written.push(value);
    });
    render(ClassicShell, {
      nav,
      settingsHref: "/settings",
      sharedCookieDomain: "other.example",
      children
    });
    await fireEvent.click(screen.getAllByRole("button", { name: "Community" })[0]);
    expect(written).toEqual([
      "sekai_nav_collapsed=community; Path=/; Max-Age=31536000; SameSite=Lax"
    ]);
  });

  it("closes the temporary drawer when the window widens to the desktop layout", async () => {
    const listeners = new Set<() => void>();
    const desktop = {
      matches: false,
      addEventListener: (_: string, listener: () => void) => listeners.add(listener),
      removeEventListener: (_: string, listener: () => void) => listeners.delete(listener)
    };
    vi.stubGlobal("matchMedia", (query: string) =>
      query === "(min-width: 900px)" ? desktop : { ...desktop, matches: false }
    );
    try {
      render(ClassicShell, { nav, settingsHref: "/settings", children });
      await fireEvent.click(document.querySelector(".cv-shell__app-bar--mobile button")!);
      await tick();
      expect(screen.getByRole("dialog", { name: "Navigation" })).toBeTruthy();
      expect(document.body.style.overflow).toBe("hidden");

      desktop.matches = true;
      for (const listener of listeners) listener();
      await tick();
      await tick();
      expect(screen.queryByRole("dialog")).toBeNull();
      expect(document.body.style.overflow).toBe("");
      expect(document.activeElement).toBe(document.querySelector("main"));
      expect(listeners.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
