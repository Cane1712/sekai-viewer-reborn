// @vitest-environment jsdom

import { cleanup, fireEvent, render, waitFor } from "@testing-library/svelte";
import { createRawSnippet, flushSync, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { uiLocaleNameByCode, type SupportedUiLocale } from "#lib/i18n/region.js";
import type { LayoutData } from "./$types";

const navigation = vi.hoisted(() => ({
  refreshAll: vi.fn<() => Promise<void>>(async () => {})
}));

vi.mock("$app/navigation", () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn(),
  refreshAll: navigation.refreshAll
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

const renderLayout = (uiLocale: SupportedUiLocale = "en", sidebarCollapsed = false) =>
  render(Layout, {
    data: {
      uiLocale,
      siteVersion: "0.0.0",
      sidebarCollapsed,
      i18nMessages: {},
      globalNotices: [],
      assetBase: "/assets"
    } satisfies LayoutData,
    children: createRawSnippet(() => ({ render: () => "<div></div>" }))
  });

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

// Options of the picker's complete list (the current locale is also suggested above it).
const optionFor = (menu: HTMLElement, locale: SupportedUiLocale): HTMLElement => {
  const option = menu.querySelector<HTMLElement>(`[role="option"][id$="-all-${locale}"]`);
  if (!option) throw new Error(`no option for ${locale}`);
  return option;
};

const allLanguageOptions = (menu: HTMLElement): HTMLElement[] => [
  ...menu.querySelectorAll<HTMLElement>('[role="option"][id*="-all-"]')
];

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
  it("lists all 29 locales by native name, each tagged with its language", async () => {
    const { container } = renderLayout("en");
    const menu = await openLanguageMenu(container);

    expect(menu.querySelector('[role="combobox"]')).toBe(document.activeElement);
    const labels = allLanguageOptions(menu).map((option) => option.querySelector("bdi[lang]")!);
    expect(labels).toHaveLength(Object.keys(uiLocaleNameByCode).length);
    const locales = labels.map((label) => label.getAttribute("lang"));
    expect(new Set(locales).size).toBe(29);
    expect(locales).toEqual(expect.arrayContaining(["en", "ja-JP", "zh-TW", "ar", "he-IL"]));
    for (const label of labels) {
      const locale = label.getAttribute("lang") as SupportedUiLocale;
      expect(label.textContent).toBe(uiLocaleNameByCode[locale]);
    }
  });

  it("marks only the current locale as selected", async () => {
    const { container } = renderLayout("ja-JP");
    const menu = await openLanguageMenu(container);

    const selected = allLanguageOptions(menu).filter(
      (option) => option.getAttribute("aria-selected") === "true"
    );
    expect(selected).toEqual([optionFor(menu, "ja-JP")]);
    expect(optionFor(menu, "en").getAttribute("aria-selected")).toBe("false");
  });

  it("stores the chosen locale in the site cookie, reloads data, and closes the menu", async () => {
    const { container } = renderLayout("en");
    const menu = await openLanguageMenu(container);

    await fireEvent.click(optionFor(menu, "he-IL"));

    expect(cookieWrites).toEqual([
      "media_lab_site_ui_locale=he-IL; Path=/; Max-Age=31536000; SameSite=Lax"
    ]);
    expect(navigation.refreshAll).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(container.querySelector(`#${LANGUAGE_MENU_ID}`)).toBeNull());
  });

  it("does nothing but close the menu when the current locale is chosen again", async () => {
    const { container } = renderLayout("en");
    const menu = await openLanguageMenu(container);

    await fireEvent.click(optionFor(menu, "en"));

    expect(cookieWrites).toEqual([]);
    expect(navigation.refreshAll).not.toHaveBeenCalled();
    await waitFor(() => expect(container.querySelector(`#${LANGUAGE_MENU_ID}`)).toBeNull());
  });

  it("opens the full language list from one mobile settings row", async () => {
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
    expect(allLanguageOptions(dialog)).toHaveLength(Object.keys(uiLocaleNameByCode).length);
    await fireEvent.click(optionFor(dialog, "de"));

    expect(dialog.open).toBe(false);
    expect(cookieWrites).toEqual([
      "media_lab_site_ui_locale=de; Path=/; Max-Age=31536000; SameSite=Lax"
    ]);
    expect(navigation.refreshAll).toHaveBeenCalledTimes(1);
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
    const option = optionFor(dialog, "de");

    // A browser runs a microtask checkpoint between listeners, so Svelte has
    // already unmounted the chosen option when its click reaches the document.
    document.body.addEventListener("click", () => flushSync(), { once: true });
    option.click();
    expect(option.isConnected).toBe(false);

    await waitFor(() => expect(document.activeElement).toBe(row));
    expect(container.querySelector("#media-lab-site-mobile-settings-menu")).not.toBeNull();
    expect(row.getAttribute("aria-expanded")).toBe("false");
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

describe("media-lab-site document language", () => {
  it.each([
    ["ar", "rtl"],
    ["he-IL", "rtl"],
    ["ja-JP", "ltr"],
    ["en", "ltr"]
  ] as const)("renders %s as <html lang dir=%s>", async (locale, direction) => {
    renderLayout(locale);

    await waitFor(() => {
      expect(document.documentElement.lang).toBe(locale);
      expect(document.documentElement.dir).toBe(direction);
    });
  });
});
