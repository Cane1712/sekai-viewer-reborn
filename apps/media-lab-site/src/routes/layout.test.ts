// @vitest-environment jsdom

import { cleanup, fireEvent, render, waitFor } from "@testing-library/svelte";
import { createRawSnippet, flushSync, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";
import { uiLocaleNameByCode, type SupportedUiLocale } from "#lib/i18n/region.js";
import type { LayoutData } from "./$types";

const navigation = vi.hoisted(() => ({
  invalidate: vi.fn<(dependency: string) => Promise<void>>(async () => {})
}));

vi.mock("$app/navigation", () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn(),
  invalidate: navigation.invalidate
}));
// The layout subscribes to dictionaries that arrive after the first-paint budget.
const lateMessages = vi.hoisted(() => ({ listeners: new Set<() => void>() }));
vi.mock("@platform/i18n-runtime", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/i18n-runtime")>()),
  onLateI18nMessages: (listener: () => void) => {
    lateMessages.listeners.add(listener);
    return () => {
      lateMessages.listeners.delete(listener);
    };
  }
}));
const appState = vi.hoisted(() => ({
  page: { url: new URL("http://localhost/story-reader") }
}));
vi.mock("$app/state", () => ({
  navigating: { to: null },
  page: appState.page
}));
vi.mock("#lib/story/asset-cache-client.js", () => ({ registerStoryAssetCache: vi.fn() }));

import Layout from "./+layout.svelte";

const LANGUAGE_MENU_ID = "media-lab-site-desktop-language-menu";

let cookieWrites: string[] = [];

const createLayoutData = (
  uiLocale: SupportedUiLocale = "en",
  sidebarCollapsed = false,
  preferredRegion: LayoutData["preferredRegion"] = "jp",
  dateTimeFormat: LayoutData["dateTimeFormat"] = DEFAULT_DATE_TIME_FORMAT_PREFERENCES
) =>
  ({
    uiLocale,
    siteVersion: "0.0.0",
    sidebarCollapsed,
    dateTimeFormat,
    preferredRegion,
    i18nMessages: {},
    globalNotices: [],
    assetBase: "/assets"
  }) satisfies LayoutData;

const renderLayout = (...args: Parameters<typeof createLayoutData>) =>
  render(Layout, {
    data: createLayoutData(...args),
    children: createRawSnippet(() => ({ render: () => "<div></div>" }))
  });

// The visitor's saved locale, read when the layout activates it after mount.
const saveVisitorLocale = (locale: SupportedUiLocale) =>
  vi.spyOn(document, "cookie", "get").mockReturnValue(`sekai_ui_locale=${locale}`);

const openLanguageMenu = async (container: HTMLElement): Promise<HTMLElement> => {
  const trigger = container.querySelector<HTMLButtonElement>(
    `button[aria-controls="${LANGUAGE_MENU_ID}"]`
  );
  if (!trigger) throw new Error("language menu trigger not rendered");
  await fireEvent.click(trigger);
  const menu = container.querySelector<HTMLElement>(`#${LANGUAGE_MENU_ID}`);
  if (!menu) throw new Error("language menu did not open");
  return menu;
};

const languageOptions = (menu: HTMLElement): HTMLElement[] => [
  ...menu.querySelectorAll<HTMLElement>('[role="option"]')
];

const optionFor = async (menu: HTMLElement, locale: SupportedUiLocale): Promise<HTMLElement> => {
  const option = menu.querySelector<HTMLElement>(`[role="option"][data-locale="${locale}"]`);
  if (!option) throw new Error(`no option for ${locale}`);
  return option;
};

const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");

beforeEach(() => {
  cookieWrites = [];
  vi.spyOn(document, "cookie", "set").mockImplementation((value: string) => {
    cookieWrites.push(value);
  });
  // jsdom has no modal dialogs; mirror the native open/close behavior.
  Object.defineProperty(HTMLDialogElement.prototype, "showModal", {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true;
    }
  });
  Object.defineProperty(HTMLDialogElement.prototype, "close", {
    configurable: true,
    value(this: HTMLDialogElement) {
      if (!this.open) return;
      this.open = false;
      this.dispatchEvent(new Event("close"));
    }
  });
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  }));
});

afterEach(() => {
  cleanup();
  appState.page.url = new URL("http://localhost/story-reader");
  localStorage.clear();
  document.documentElement.removeAttribute("lang");
  document.documentElement.removeAttribute("dir");
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalShowModal)
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", originalShowModal);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  if (originalClose) Object.defineProperty(HTMLDialogElement.prototype, "close", originalClose);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

describe("media-lab-site language selector", () => {
  it("lists all 5 locales by native name without a search box", async () => {
    const { container } = renderLayout("en");
    const menu = await openLanguageMenu(container);

    expect(menu.querySelector('[role="combobox"]')).toBeNull();
    expect(menu.classList).toContain("w-56");
    const current = menu.querySelector('[role="option"][data-locale="en"]');
    expect(current).toBe(document.activeElement);

    const locales = Object.keys(uiLocaleNameByCode) as SupportedUiLocale[];
    expect(locales).toHaveLength(5);
    expect(languageOptions(menu).map((option) => option.dataset.locale)).toEqual(locales);
    for (const locale of locales) {
      const label = menu.querySelector(`[data-locale="${locale}"] bdi[lang]`);
      expect(label?.getAttribute("lang")).toBe(locale);
      expect(label?.textContent).toBe(uiLocaleNameByCode[locale]);
    }
  });

  it("marks only the current locale as selected", async () => {
    saveVisitorLocale("ja-JP");
    const { container } = renderLayout("ja-JP");
    const menu = await openLanguageMenu(container);

    const selected = languageOptions(menu).filter(
      (option) => option.getAttribute("aria-selected") === "true"
    );
    expect(selected.map((option) => option.dataset.locale)).toEqual(["ja-JP"]);
    expect((await optionFor(menu, "en")).getAttribute("aria-selected")).toBe("false");
  });

  it("stores the chosen locale in the shared cookie, reloads the UI text, and closes the menu", async () => {
    const { container } = renderLayout("en");
    const menu = await openLanguageMenu(container);

    await fireEvent.click(await optionFor(menu, "zh-TW"));

    expect(cookieWrites).toEqual(["sekai_ui_locale=zh-TW; Path=/; Max-Age=31536000; SameSite=Lax"]);
    expect(navigation.invalidate).toHaveBeenCalledExactlyOnceWith("media-lab-site:ui-locale");
    await waitFor(() => expect(container.querySelector(`#${LANGUAGE_MENU_ID}`)).toBeNull());
  });

  it("does nothing but close the menu when the current locale is chosen again", async () => {
    const { container } = renderLayout("en");
    const menu = await openLanguageMenu(container);

    await fireEvent.click(await optionFor(menu, "en"));

    expect(cookieWrites).toEqual([]);
    expect(navigation.invalidate).not.toHaveBeenCalled();
    await waitFor(() => expect(container.querySelector(`#${LANGUAGE_MENU_ID}`)).toBeNull());
  });

  it("opens the language picker from one mobile settings row", async () => {
    const { container } = renderLayout("en");
    const trigger = container.querySelector<HTMLButtonElement>(
      'button[aria-controls="media-lab-site-mobile-settings-menu"]'
    );
    await fireEvent.click(trigger!);
    await tick();

    const menu = container.querySelector<HTMLElement>("#media-lab-site-mobile-settings-menu")!;
    expect(menu.querySelectorAll('[role="option"]')).toHaveLength(0);
    const row = menu.querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]')!;
    expect(row.textContent).toContain(uiLocaleNameByCode.en);
    await fireEvent.click(row);

    const dialog = container.querySelector("dialog")!;
    // Mounted outside the sm:hidden settings subtree.
    expect(dialog.closest(".sm\\:hidden")).toBeNull();
    expect(dialog.open).toBe(true);
    expect(dialog.querySelector('[role="combobox"]')).toBeNull();
    await fireEvent.click(await optionFor(dialog, "ko-KR"));

    expect(dialog.open).toBe(false);
    expect(cookieWrites).toEqual(["sekai_ui_locale=ko-KR; Path=/; Max-Age=31536000; SameSite=Lax"]);
    expect(navigation.invalidate).toHaveBeenCalledExactlyOnceWith("media-lab-site:ui-locale");
    expect(container.querySelector("#media-lab-site-mobile-settings-menu")).not.toBeNull();
  });

  it("keeps the settings open and refocuses the row after a tapped choice", async () => {
    const { container } = renderLayout("en");
    container
      .querySelector<HTMLButtonElement>(
        'button[aria-controls="media-lab-site-mobile-settings-menu"]'
      )!
      .click();
    await tick();
    const row = container.querySelector<HTMLButtonElement>(
      '#media-lab-site-mobile-settings-menu button[aria-haspopup="dialog"]'
    )!;
    row.click();
    await tick();
    const dialog = container.querySelector("dialog")!;
    const option = await optionFor(dialog, "ko-KR");

    // A browser runs a microtask checkpoint between listeners, so Svelte has
    // already unmounted the chosen option when its click reaches the document.
    document.body.addEventListener("click", () => flushSync(), { once: true });
    option.click();
    expect(option.isConnected).toBe(false);

    await waitFor(() => expect(document.activeElement).toBe(row));
    expect(container.querySelector("#media-lab-site-mobile-settings-menu")).not.toBeNull();
    expect(row.getAttribute("aria-expanded")).toBe("false");
  });

  it("opens the language picker from the mobile header button and refocuses it", async () => {
    const { container } = renderLayout("en");
    const settingsButton = container.querySelector<HTMLButtonElement>(
      'button[aria-controls="media-lab-site-mobile-settings-menu"]'
    )!;
    const languageButton = settingsButton
      .closest(".sm\\:hidden")!
      .querySelector<HTMLButtonElement>('button[aria-haspopup="dialog"]:not([aria-controls])')!;
    expect(languageButton.getAttribute("aria-label")).toBe("Change language: English");
    expect(languageButton.title).toBe("Change language: English");
    expect(languageButton.compareDocumentPosition(settingsButton)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    );
    settingsButton.click();
    await tick();
    expect(container.querySelector("#media-lab-site-mobile-settings-menu")).not.toBeNull();

    languageButton.click();
    await tick();
    const dialog = container.querySelector("dialog")!;
    expect(dialog.open).toBe(true);
    expect(languageButton.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector("#media-lab-site-mobile-settings-menu")).toBeNull();
    const option = await optionFor(dialog, "ko-KR");
    document.body.addEventListener("click", () => flushSync(), { once: true });
    option.click();

    await waitFor(() => expect(document.activeElement).toBe(languageButton));
    expect(dialog.open).toBe(false);
    expect(languageButton.getAttribute("aria-expanded")).toBe("false");
  });
});

describe("media-lab-site shell title", () => {
  afterEach(() => {
    appState.page.url = new URL("http://localhost/story-reader");
  });

  it.each(["/", "/live2d"])("leaves the page heading to %s itself", (pathname) => {
    appState.page.url = new URL(`http://localhost${pathname}`);
    const { container } = renderLayout();

    expect(container.querySelector("main")).not.toBeNull();
    expect(container.querySelectorAll("h1")).toHaveLength(0);
  });
});

describe("media-lab-site sidebar rail", () => {
  it("renders the saved collapsed rail and stores the choice in the site cookie", async () => {
    const { container } = renderLayout("en", true);
    const rail = container.querySelector<HTMLElement>("#media-lab-site-drawer-panel")!;
    expect(rail.hasAttribute("data-collapsed")).toBe(true);

    const toggle = container.querySelector<HTMLButtonElement>(
      'button[aria-label="Expand sidebar"]'
    );
    expect(toggle?.getAttribute("aria-expanded")).toBe("false");
    await fireEvent.click(toggle!);

    expect(rail.hasAttribute("data-collapsed")).toBe(false);
    expect(toggle?.getAttribute("aria-label")).toBe("Collapse sidebar");
    expect(cookieWrites).toContain(
      "media_lab_site_sidebar_collapsed=0; Path=/; Max-Age=31536000; SameSite=Lax"
    );
  });
});

describe("media-lab-site visitor language activation", () => {
  afterEach(() => {
    document.documentElement.removeAttribute("data-i18n-pending");
  });

  it("reloads the UI text when a late dictionary arrives, until unmounted", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-GB"]);
    const { unmount } = renderLayout("en");
    await waitFor(() => expect(lateMessages.listeners.size).toBe(1));

    for (const listener of lateMessages.listeners) listener();
    expect(navigation.invalidate).toHaveBeenCalledExactlyOnceWith("media-lab-site:ui-locale");

    unmount();
    expect(lateMessages.listeners.size).toBe(0);
  });

  it("activates the saved language after the English first render and reloads the text", async () => {
    saveVisitorLocale("ko-KR");
    document.documentElement.dir = "rtl";
    document.documentElement.setAttribute("data-i18n-pending", "");
    renderLayout("en");

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("ko-KR");
      expect(document.documentElement.dir).toBe("ltr");
    });
    expect(navigation.invalidate).toHaveBeenCalledExactlyOnceWith("media-lab-site:ui-locale");
    await waitFor(() =>
      expect(document.documentElement.hasAttribute("data-i18n-pending")).toBe(false)
    );
  });

  it("keeps English without reloading anything", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-GB"]);
    document.documentElement.setAttribute("data-i18n-pending", "");
    renderLayout("en");

    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
    expect(navigation.invalidate).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(document.documentElement.hasAttribute("data-i18n-pending")).toBe(false)
    );
  });

  it("shows the text and reports it when the language fails to load", async () => {
    saveVisitorLocale("ja-JP");
    document.documentElement.setAttribute("data-i18n-pending", "");
    navigation.invalidate.mockRejectedValueOnce(new Error("offline"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    renderLayout("en");

    await waitFor(() =>
      expect(document.documentElement.hasAttribute("data-i18n-pending")).toBe(false)
    );
    expect(consoleError).toHaveBeenCalledWith(
      "media-lab-site: failed to load the interface language",
      expect.any(Error)
    );
  });
});

describe("media-lab-site shared settings", () => {
  const pressedPrimaryRegion = async (container: HTMLElement): Promise<string | undefined> => {
    await fireEvent.click(
      container.querySelector<HTMLButtonElement>(
        'button[aria-controls="media-lab-site-desktop-settings-menu"]'
      )!
    );
    return container
      .querySelector('#media-lab-site-desktop-settings-menu button[aria-pressed="true"]')
      ?.textContent?.trim();
  };

  it("lists the phone settings as rows with both regions and six palette swatches", async () => {
    const { container } = renderLayout("en");
    await fireEvent.click(
      container.querySelector<HTMLButtonElement>(
        'button[aria-controls="media-lab-site-mobile-settings-menu"]'
      )!
    );

    const panel = container.querySelector<HTMLElement>("#media-lab-site-mobile-settings-menu")!;
    expect(panel.className).toContain("w-[min(24rem,calc(100vw-1rem))]");
    const groups = [...panel.querySelectorAll<HTMLElement>('[role="group"]')];
    // Primary and secondary region, palette, appearance and time format.
    expect(groups).toHaveLength(5);
    const secondary = [...groups[1]!.querySelectorAll("button")];
    await fireEvent.click(secondary.find((button) => button.textContent?.trim() === "KR")!);
    expect(groups[1]!.querySelector('button[aria-pressed="true"]')?.textContent?.trim()).toBe("KR");
    const swatches = [...groups[2]!.querySelectorAll("button")];
    expect(swatches).toHaveLength(6);
    await fireEvent.click(swatches[1]!);
    expect(document.documentElement.dataset.theme).toBe("rin");
  });

  it("copies the legacy locale cookie and theme to the shared cookies on first load", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue("media_lab_site_ui_locale=ko-KR");
    localStorage.setItem("media_lab_site_theme_name", "mint");
    localStorage.setItem("media_lab_site_theme_mode", "dark");

    renderLayout("ko-KR");

    await waitFor(() =>
      expect(cookieWrites).toEqual([
        "sekai_ui_locale=ko-KR; Path=/; Max-Age=31536000; SameSite=Lax",
        "sekai_theme_name=miku; Path=/; Max-Age=31536000; SameSite=Lax",
        "sekai_theme_mode=dark; Path=/; Max-Age=31536000; SameSite=Lax"
      ])
    );
    // The retired mint palette reads as Miku.
    expect(document.documentElement.dataset.theme).toBe("miku");
  });

  it("starts the primary region at the shared region without ?region=", async () => {
    const { container } = renderLayout("en", false, "kr");
    expect(await pressedPrimaryRegion(container)).toBe("KR");
  });

  it("lets an explicit ?region= win over the shared region", async () => {
    appState.page.url = new URL("http://localhost/story-reader?region=tw");
    const { container } = renderLayout("en", false, "kr");
    expect(await pressedPrimaryRegion(container)).toBe("TW");
  });
});

describe("media-lab-site date and time formats", () => {
  const openSettings = async (container: HTMLElement): Promise<HTMLElement> => {
    await fireEvent.click(
      container.querySelector<HTMLButtonElement>(
        'button[aria-controls="media-lab-site-desktop-settings-menu"]'
      )!
    );
    return container.querySelector<HTMLElement>("#media-lab-site-desktop-settings-menu")!;
  };
  const pressed = (menu: HTMLElement, label: string): string | null =>
    [...menu.querySelectorAll("button")]
      .find((button) => button.textContent?.trim() === label)
      ?.getAttribute("aria-pressed") ?? null;

  it("shows the server's formats and saves a change to the shared cookies", async () => {
    const { container } = renderLayout("en", false, "jp", {
      timeFormat: "24",
      dateFormat: "dmy"
    });
    const menu = await openSettings(container);
    expect(pressed(menu, "24-hour")).toBe("true");
    expect(pressed(menu, "31/12/2026")).toBe("true");

    await fireEvent.click(
      [...menu.querySelectorAll("button")].find((b) => b.textContent?.trim() === "12-hour")!
    );
    await fireEvent.click(
      [...menu.querySelectorAll("button")].find((b) => b.textContent?.trim() === "2026-12-31")!
    );

    expect(pressed(menu, "12-hour")).toBe("true");
    expect(pressed(menu, "2026-12-31")).toBe("true");
    expect(cookieWrites).toContain("sekai_time_format=12; Path=/; Max-Age=31536000; SameSite=Lax");
    expect(cookieWrites).toContain("sekai_date_format=ymd; Path=/; Max-Age=31536000; SameSite=Lax");
  });

  it("keeps a changed format when a navigation hands the layout its page-load data again", async () => {
    const pageLoadData = createLayoutData("en", false, "jp", {
      timeFormat: "24",
      dateFormat: "dmy"
    });
    const { container, rerender } = render(Layout, {
      data: pageLoadData,
      children: createRawSnippet(() => ({ render: () => "<div></div>" }))
    });
    const menu = await openSettings(container);
    await fireEvent.click(
      [...menu.querySelectorAll("button")].find((b) => b.textContent?.trim() === "12-hour")!
    );

    // The universal layout load returns a new object that still holds the server's value.
    await rerender({ data: { ...pageLoadData } });

    expect(pressed(menu, "12-hour")).toBe("true");
    expect(pressed(menu, "24-hour")).toBe("false");
  });

  it("renews saved formats on load", async () => {
    vi.spyOn(document, "cookie", "get").mockReturnValue(
      "sekai_time_format=24; sekai_date_format=mdy"
    );
    renderLayout("en");
    await waitFor(() =>
      expect(cookieWrites.map((write) => write.split(";")[0])).toEqual(
        expect.arrayContaining(["sekai_time_format=24", "sekai_date_format=mdy"])
      )
    );
  });
});
