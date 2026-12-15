import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/svelte";
import { createRawSnippet, flushSync, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
  type DateTimeFormatPreferences
} from "@platform/ui-shell/date-time-format";
import { goto, invalidate } from "$app/navigation";
import Layout from "./+layout.svelte";
import LayoutWithHomeSiteUpdateNotice from "#lib/test/LayoutWithHomeSiteUpdateNotice.svelte";
import { PREFERRED_REGION_STORAGE_KEY } from "#lib/i18n/region.js";
import { SHARED_PREFERRED_REGION_COOKIE_NAME as PREFERRED_REGION_COOKIE_NAME } from "@platform/ui-shell/shared-settings";
import type { GlobalNotice } from "@platform/ui-shell";
import type { LayoutData } from "./$types";

type TourProps = {
  open: boolean;
  steps: readonly {
    target?: string;
    title: string;
    description: string;
    link?: { label: string; href: string };
  }[];
  finishLabel: string;
  progressLabel: string;
  spotlightLabel: string;
  skipLabel?: string;
  onStepChange: (index: number) => Promise<void>;
  resolveTarget: (target: string) => HTMLElement | readonly HTMLElement[] | null;
  fallbackFocus: () => HTMLElement | null;
  bottomReserve: () => number;
  onClose: () => void;
  onComplete: () => void;
};
type NavigationDetails = { type: string; shallow: boolean; willUnload: boolean };
const tour = vi.hoisted(() => ({ props: null as TourProps | null }));
const appState = vi.hoisted(() => ({
  updated: { current: false },
  navigating: { to: null as { params: Record<string, string> | null } | null },
  page: {
    url: new URL("http://localhost/cards/jp"),
    error: null as Error | null,
    route: { id: "/cards/[region]" as string | null },
    params: { region: "jp" } as Record<string, string>
  }
}));
const navigationCallbacks = vi.hoisted(() => [] as ((navigation: NavigationDetails) => void)[]);
const onboardingState = vi.hoisted(() => ({
  seen: false,
  seenVersion: null as string | null,
  writeSeen: (() => {}) as () => void,
  writeSeenVersion: (() => {}) as (version: string) => void,
  // Runs the real storage helpers against `localStorage` instead of the fields above.
  realStorage: false
}));
const publicEnv = vi.hoisted(() => ({
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: "",
  PUBLIC_TOOLS_SITE_BASE_URL: ""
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
vi.mock("$app/env/public", async (importOriginal) => {
  const original = await importOriginal<Record<string, string>>();
  return {
    ...original,
    get PUBLIC_MEDIA_LAB_SITE_BASE_URL() {
      return publicEnv.PUBLIC_MEDIA_LAB_SITE_BASE_URL;
    },
    get PUBLIC_TOOLS_SITE_BASE_URL() {
      return publicEnv.PUBLIC_TOOLS_SITE_BASE_URL;
    }
  };
});

const { fetchGlobalNotices } = vi.hoisted(() => ({
  fetchGlobalNotices: vi.fn(async (): Promise<readonly GlobalNotice[]> => [])
}));
vi.mock("@platform/ui-shell/global-notices", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@platform/ui-shell/global-notices")>()),
  fetchGlobalNotices
}));

vi.mock("#lib/components/OnboardingDialog.svelte", () => ({
  default: (_anchor: unknown, props: TourProps) => {
    tour.props = props;
    return {};
  }
}));
vi.mock("$app/state", () => ({
  navigating: appState.navigating,
  page: appState.page,
  updated: appState.updated
}));
vi.mock("$app/navigation", () => ({
  beforeNavigate: (callback: (navigation: NavigationDetails) => void) =>
    navigationCallbacks.push(callback),
  goto: vi.fn(async () => {}),
  invalidate: vi.fn(async () => {})
}));
vi.mock("$app/paths", () => ({
  asset: (path: string) => path,
  // Fills route params like SvelteKit's `resolve`; plain paths pass through.
  resolve: (path: string, params: Record<string, string> = {}) =>
    path.replace(/\[(\w+)\]/g, (_, name: string) => params[name] ?? "")
}));
vi.mock("#lib/onboarding.js", async (importOriginal) => {
  const real = await importOriginal<typeof import("#lib/onboarding.js")>();
  return {
    readOnboardingSeen: () =>
      onboardingState.realStorage ? real.readOnboardingSeen() : onboardingState.seen,
    readSeenSiteVersion: () =>
      onboardingState.realStorage ? real.readSeenSiteVersion() : onboardingState.seenVersion,
    writeOnboardingSeen: () =>
      onboardingState.realStorage ? real.writeOnboardingSeen() : onboardingState.writeSeen(),
    writeSeenSiteVersion: (version: string) =>
      onboardingState.realStorage
        ? real.writeSeenSiteVersion(version)
        : onboardingState.writeSeenVersion(version),
    isOnboardingMotionReduced: () => true
  };
});
vi.mock("#lib/i18n/runtime.js", async () => {
  const { readable } = await import("svelte/store");
  return {
    // Japanese marks its keys so a test can tell refreshed labels from stale ones.
    createI18nTranslator: (locale: string) => (key: string) =>
      locale === "ja-JP" ? `ja:${key}` : key,
    resolveStreamingMessages: () => ({}),
    requestI18nLocale: () => 0,
    setI18nLocale: async (locale: string) => locale,
    isLocaleLoading: readable(false)
  };
});

let viewport = 1440;
const originalShowModal = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "showModal");
const originalClose = Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, "close");
let originalRootLanguage: string | null = null;
let originalRootDirection: string | null = null;
let writeSeen = vi.fn();
let writeSeenVersion = vi.fn();
beforeEach(() => {
  tour.props = null;
  appState.updated.current = false;
  appState.page.url = new URL("http://localhost/cards/jp");
  appState.page.error = null;
  appState.page.route = { id: "/cards/[region]" };
  appState.page.params = { region: "jp" };
  appState.navigating.to = null;
  navigationCallbacks.length = 0;
  onboardingState.seen = false;
  onboardingState.seenVersion = null;
  writeSeen = vi.fn();
  onboardingState.writeSeen = writeSeen;
  writeSeenVersion = vi.fn();
  onboardingState.writeSeenVersion = writeSeenVersion;
  onboardingState.realStorage = false;
  publicEnv.PUBLIC_MEDIA_LAB_SITE_BASE_URL = "";
  publicEnv.PUBLIC_TOOLS_SITE_BASE_URL = "";
  originalRootLanguage = document.documentElement.getAttribute("lang");
  originalRootDirection = document.documentElement.getAttribute("dir");
  localStorage.clear();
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
    matches: query.includes("max-width: 639px")
      ? viewport < 640
      : query.includes("min-width: 64rem")
        ? viewport >= 1024
        : query.includes("min-width: 1280px") && viewport >= 1280,
    media: query,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn()
  }));
  vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(30, 70, 240, 44)
  );
  vi.spyOn(HTMLElement.prototype, "getClientRects").mockReturnValue([
    new DOMRect(30, 70, 240, 44)
  ] as unknown as DOMRectList);
});
afterEach(() => {
  cleanup();
  fetchGlobalNotices.mockClear();
  for (const name of ["content_site_sidebar_collapsed", "sekai_time_format", "sekai_date_format"]) {
    document.cookie = `${name}=; Max-Age=0; Path=/`;
  }
  document.documentElement.removeAttribute("data-sidebar-collapsed");
  if (originalRootLanguage === null) {
    document.documentElement.removeAttribute("lang");
  } else {
    document.documentElement.setAttribute("lang", originalRootLanguage);
  }
  if (originalRootDirection === null) {
    document.documentElement.removeAttribute("dir");
  } else {
    document.documentElement.setAttribute("dir", originalRootDirection);
  }
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  if (originalShowModal)
    Object.defineProperty(HTMLDialogElement.prototype, "showModal", originalShowModal);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "showModal");
  if (originalClose) Object.defineProperty(HTMLDialogElement.prototype, "close", originalClose);
  else Reflect.deleteProperty(HTMLDialogElement.prototype, "close");
});

const setup = async (
  width: number,
  uiLocale: LayoutData["uiLocale"] = "en",
  sidebarCollapsed = false,
  pageHtml = "<div></div>",
  dateTimeFormat: DateTimeFormatPreferences = DEFAULT_DATE_TIME_FORMAT_PREFERENCES
) => {
  viewport = width;
  // The server renders neither: the layout reads both cookies in the browser on mount.
  if (sidebarCollapsed) document.cookie = "content_site_sidebar_collapsed=1; Path=/";
  document.cookie = `sekai_time_format=${dateTimeFormat.timeFormat}; Path=/`;
  document.cookie = `sekai_date_format=${dateTimeFormat.dateFormat}; Path=/`;
  const result = render(Layout, {
    data: {
      uiLocale,
      siteVersion: "0.0.2",
      i18nMessages: {}
    } satisfies LayoutData,
    children: createRawSnippet(() => ({ render: () => pageHtml }))
  });
  await waitFor(() => expect(tour.props).not.toBeNull());
  const props = tour.props!;
  const prepare = (target: string) => {
    const index = props.steps.findIndex((step) => step.target === target);
    expect(index).toBeGreaterThanOrEqual(0);
    return props.onStepChange(index);
  };
  const button = (id: string) =>
    result.container.querySelector<HTMLButtonElement>(`button[aria-controls="${id}"]`)!;
  // The settings entry restarts the tour directly.
  const openTour = async () => {
    button(
      width < 640 ? "content-site-mobile-settings-menu" : "content-site-desktop-settings-menu"
    ).click();
    await tick();
    screen.getByRole("button", { name: "settings.openOnboarding" }).click();
    await tick();
    expect(props.open).toBe(true);
  };
  return { ...result, props, prepare, button, openTour };
};

const findLanguage = (host: HTMLElement, name: RegExp) =>
  within(host).getByRole("option", { name });

describe("visitor language activation", () => {
  afterEach(() => {
    document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
    document.documentElement.removeAttribute("data-i18n-pending");
  });

  it("reloads the UI text when a late dictionary arrives, until unmounted", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-GB"]);
    const { unmount } = await setup(1440);
    await waitFor(() => expect(lateMessages.listeners.size).toBe(1));

    for (const listener of lateMessages.listeners) listener();
    expect(invalidate).toHaveBeenCalledExactlyOnceWith("content-site:ui-locale");

    unmount();
    expect(lateMessages.listeners.size).toBe(0);
  });

  it("activates the saved language after the English first render and reloads the text", async () => {
    document.cookie = "sekai_ui_locale=ko-KR; Path=/";
    document.documentElement.dir = "rtl";
    document.documentElement.setAttribute("data-i18n-pending", "");
    const { button } = await setup(1440);

    await waitFor(() => {
      expect(document.documentElement.lang).toBe("ko-KR");
      expect(document.documentElement.dir).toBe("ltr");
    });
    expect(invalidate).toHaveBeenCalledWith("content-site:ui-locale");
    expect(button("content-site-locale-menu").getAttribute("aria-label")).toBe(
      "aria.switchUiLanguageCurrent: ko-KR"
    );
    await waitFor(() =>
      expect(document.documentElement.hasAttribute("data-i18n-pending")).toBe(false)
    );
  });

  it("keeps English without reloading anything", async () => {
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["en-GB"]);
    document.documentElement.setAttribute("data-i18n-pending", "");
    await setup(1440);

    await waitFor(() => expect(document.documentElement.lang).toBe("en"));
    expect(invalidate).not.toHaveBeenCalled();
    await waitFor(() =>
      expect(document.documentElement.hasAttribute("data-i18n-pending")).toBe(false)
    );
  });

  it("shows the text and reports it when the language fails to load", async () => {
    document.cookie = "sekai_ui_locale=ja-JP; Path=/";
    document.documentElement.setAttribute("data-i18n-pending", "");
    vi.mocked(invalidate).mockRejectedValueOnce(new Error("offline"));
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    await setup(1440);

    await waitFor(() =>
      expect(document.documentElement.hasAttribute("data-i18n-pending")).toBe(false)
    );
    expect(consoleError).toHaveBeenCalledWith(
      "content-site: failed to load the interface language",
      expect.any(Error)
    );
  });
});

it("moves the legacy theme and locale to the shared cookies and applies them", async () => {
  // The retired sakura palette reads as Megurine Luka.
  localStorage.setItem("content_site_theme_name", "sakura");
  localStorage.setItem("content_site_theme_mode", "dark");
  document.cookie = "content_site_ui_locale=ja-JP; Path=/";

  await setup(1440, "ja-JP");

  expect(document.cookie).toContain("sekai_theme_name=luka");
  expect(document.cookie).toContain("sekai_theme_mode=dark");
  expect(document.cookie).toContain("sekai_ui_locale=ja-JP");
  expect(document.documentElement.getAttribute("data-theme")).toBe("luka");
  expect(document.documentElement.classList.contains("dark")).toBe(true);
  expect(localStorage.getItem("content_site_theme_name")).toBe("sakura");
  for (const name of [
    "sekai_theme_name",
    "sekai_theme_mode",
    "sekai_ui_locale",
    "content_site_ui_locale"
  ]) {
    document.cookie = `${name}=; Max-Age=0; Path=/`;
  }
  document.documentElement.classList.remove("dark");
});

it("renders the saved collapsed rail and shows the full rail during the tour", async () => {
  const { props, container, openTour } = await setup(1440, "en", true);
  const rail = container.querySelector<HTMLElement>("#content-site-drawer-panel")!;
  expect(rail.hasAttribute("data-collapsed")).toBe(true);

  // The tour points at the whole sidebar, so it shows its labels.
  await openTour();
  expect(rail.hasAttribute("data-collapsed")).toBe(false);
  expect(screen.getByRole("button", { name: "shared.shell.collapseSidebar" })).toBeTruthy();

  props.onClose();
  await tick();

  expect(rail.hasAttribute("data-collapsed")).toBe(true);
  const toggle = screen.getByRole("button", { name: "shared.shell.expandSidebar" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(within(rail).getByRole("link", { name: "navigation.cards" })).toBeTruthy();
});

it("measures a desktop tour step only after the expanding rail settles", async () => {
  const { prepare, container, openTour } = await setup(1440, "en", true);
  await openTour();
  const panel = container.querySelector<HTMLElement>("#content-site-drawer-panel")!;
  let finishWidth = () => {};
  const finished = new Promise<void>((resolve) => {
    finishWidth = resolve;
  });
  Object.defineProperty(panel, "getAnimations", { value: () => [{ finished }] });
  let prepared = false;

  const step = prepare("navigation").then(() => {
    prepared = true;
  });
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(prepared).toBe(false);

  finishWidth();
  await step;
  expect(prepared).toBe(true);
});

it("saves the rail choice in the content-site cookie", async () => {
  const cookieWrites: string[] = [];
  vi.spyOn(document, "cookie", "set").mockImplementation((value: string) => {
    cookieWrites.push(value);
  });
  await setup(1440);

  screen.getByRole("button", { name: "shared.shell.collapseSidebar" }).click();
  await tick();

  expect(cookieWrites).toContain(
    "content_site_sidebar_collapsed=1; Path=/; Max-Age=31536000; SameSite=Lax"
  );
});

it("hosts the language list in a compact desktop popover", async () => {
  const { button, container } = await setup(1440);
  const trigger = button("content-site-locale-menu");
  trigger.click();
  await tick();

  const menu = container.querySelector<HTMLElement>("#content-site-locale-menu")!;
  expect(menu.getAttribute("role")).toBe("dialog");
  expect(menu.classList.contains("w-56")).toBe(true);
  expect(menu.classList.contains("max-h-[calc(100dvh-6rem)]")).toBe(true);
  expect(menu.classList.contains("overflow-y-auto")).toBe(true);
  expect(menu.classList.contains("overflow-x-hidden")).toBe(true);
  expect(within(menu).queryByRole("combobox")).toBeNull();
  expect(
    within(menu)
      .getAllByRole("option")
      .map((option) => option.dataset.locale)
  ).toEqual(["en", "ja-JP", "ko-KR", "zh-CN", "zh-TW"]);
  const current = within(menu).getByRole("option", { selected: true });
  expect(current.dataset.locale).toBe("en");
  expect(document.activeElement).toBe(current);

  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await tick();
  expect(container.querySelector("#content-site-locale-menu")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it("applies a language chosen in the desktop picker and closes it", async () => {
  const { button, container } = await setup(1440);
  button("content-site-locale-menu").click();
  await tick();

  const menu = container.querySelector<HTMLElement>("#content-site-locale-menu")!;
  findLanguage(menu, /日本語/).click();

  await waitFor(() => expect(invalidate).toHaveBeenCalledWith("content-site:ui-locale"));
  expect(document.cookie).toContain("sekai_ui_locale=ja-JP");
  await waitFor(() => expect(container.querySelector("#content-site-locale-menu")).toBeNull());
  document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
});

it("lists the phone settings as one row each, in order, with six palette swatches", async () => {
  const { button, container } = await setup(390);
  button("content-site-mobile-settings-menu").click();
  await tick();

  const panel = container.querySelector<HTMLElement>("#content-site-mobile-settings-menu")!;
  expect(panel.className).toContain("w-[min(24rem,calc(100vw-1rem))]");
  // Stops above the bottom navigation.
  expect(panel.className).toContain("max-h-[calc(100dvh-10rem)]");
  expect(panel.querySelector("h2, h3, [role='heading']")).toBeNull();
  const labels = [...panel.querySelectorAll<HTMLElement>("span[title]")].map(
    (label) => label.title
  );
  expect(labels.slice(0, 2)).toEqual(["settings.gameContentRegion", "settings.showSpoilerContent"]);
  expect(labels.slice(-5)).toEqual([
    "settings.theme",
    "settings.appearance",
    "shared.settings.timeFormat",
    "shared.settings.dateFormat",
    "shared.settings.interfaceLanguage"
  ]);
  expect(within(panel).getByRole("checkbox", { name: "settings.showSpoilerContent" })).toBeTruthy();

  const swatches = within(
    within(panel).getByRole("group", { name: "settings.theme" })
  ).getAllByRole("button");
  expect(swatches.map((swatch) => swatch.textContent?.trim())).toEqual([
    "shared.theme.miku",
    "shared.theme.rin",
    "shared.theme.len",
    "shared.theme.luka",
    "shared.theme.meiko",
    "shared.theme.kaito"
  ]);
  expect(swatches[0]!.getAttribute("aria-pressed")).toBe("true");
  swatches[5]!.click();
  await tick();
  expect(document.documentElement.dataset.theme).toBe("kaito");
  expect(document.cookie).toContain("sekai_theme_name=kaito");

  const appearance = within(panel).getByRole("group", { name: "settings.appearance" });
  within(appearance).getByRole("button", { name: "shared.theme.dark" }).click();
  await tick();
  expect(document.documentElement.classList.contains("dark")).toBe(true);
  document.cookie = "sekai_theme_name=; Max-Age=0; Path=/";
  document.cookie = "sekai_theme_mode=; Max-Age=0; Path=/";
});

it("opens the mobile language dialog from one settings row and closes it on selection", async () => {
  const { button, container } = await setup(390);
  button("content-site-mobile-settings-menu").click();
  await tick();

  const panel = container.querySelector<HTMLElement>("#content-site-mobile-settings-menu")!;
  // No language list inside the panel; the date format select's native options are fine.
  expect(panel.querySelectorAll('[role="option"]')).toHaveLength(0);
  const row = within(panel).getByRole<HTMLButtonElement>("button", {
    name: /settings\.interfaceLanguage/
  });
  expect(row.textContent).toContain("shared.settings.interfaceLanguage");
  expect(row.textContent).toContain("English");
  row.click();
  await tick();

  const dialog = container.querySelector("dialog")!;
  // Mounted outside the sm:hidden settings subtree.
  expect(dialog.closest(".sm\\:hidden")).toBeNull();
  expect(dialog.open).toBe(true);
  expect(row.getAttribute("aria-expanded")).toBe("true");
  findLanguage(dialog, /한국어/).click();
  await tick();

  expect(dialog.open).toBe(false);
  await waitFor(() => expect(invalidate).toHaveBeenCalledWith("content-site:ui-locale"));
  expect(container.querySelector("#content-site-mobile-settings-menu")).not.toBeNull();
  document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
});

it("keeps the mobile settings open and refocuses the row after a tapped language", async () => {
  const { button, container } = await setup(390);
  button("content-site-mobile-settings-menu").click();
  await tick();
  const row = within(
    container.querySelector<HTMLElement>("#content-site-mobile-settings-menu")!
  ).getByRole<HTMLButtonElement>("button", { name: /settings\.interfaceLanguage/ });
  row.click();
  await tick();
  const option = findLanguage(container.querySelector("dialog")!, /한국어/);

  // A browser runs a microtask checkpoint between listeners, so Svelte has
  // already unmounted the chosen option when its click reaches the document.
  document.body.addEventListener("click", () => flushSync(), { once: true });
  option.click();
  expect(option.isConnected).toBe(false);

  await waitFor(() => expect(document.activeElement).toBe(row));
  expect(container.querySelector("#content-site-mobile-settings-menu")).not.toBeNull();
  expect(row.textContent).toContain("한국어");
  document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
});

it("opens the language dialog from the mobile header button and refocuses it", async () => {
  const { button, container } = await setup(390);
  const settingsButton = button("content-site-mobile-settings-menu");
  const languageButton = within(
    settingsButton.closest<HTMLElement>(".sm\\:hidden")!
  ).getByRole<HTMLButtonElement>("button", {
    name: "shared.settings.switchInterfaceLanguage: English"
  });
  expect(languageButton.title).toBe("shared.settings.switchInterfaceLanguage: English");
  expect(languageButton.getAttribute("aria-haspopup")).toBe("dialog");
  expect(languageButton.compareDocumentPosition(settingsButton)).toBe(
    Node.DOCUMENT_POSITION_FOLLOWING
  );
  settingsButton.click();
  await tick();
  expect(container.querySelector("#content-site-mobile-settings-menu")).not.toBeNull();

  languageButton.click();
  await tick();

  const dialog = container.querySelector("dialog")!;
  expect(dialog.open).toBe(true);
  expect(languageButton.getAttribute("aria-expanded")).toBe("true");
  expect(container.querySelector("#content-site-mobile-settings-menu")).toBeNull();
  const option = findLanguage(dialog, /한국어/);
  document.body.addEventListener("click", () => flushSync(), { once: true });
  option.click();

  await waitFor(() => expect(document.activeElement).toBe(languageButton));
  expect(dialog.open).toBe(false);
  expect(languageButton.getAttribute("aria-expanded")).toBe("false");
  document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
});

it("refreshes every settings label, including ongoing-first, after a language switch", async () => {
  const { button, container } = await setup(1440);
  button("content-site-locale-menu").click();
  await tick();
  findLanguage(
    container.querySelector<HTMLElement>("#content-site-locale-menu")!,
    /日本語/
  ).click();
  await waitFor(() => expect(container.querySelector("#content-site-locale-menu")).toBeNull());

  button("content-site-desktop-settings-menu").click();
  await tick();
  const settings = container.querySelector<HTMLElement>("#content-site-desktop-settings-menu")!;
  await waitFor(() =>
    expect(
      within(settings).getByRole("checkbox", { name: "ja:settings.ongoingFirst" })
    ).toBeTruthy()
  );
  document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
});

it("reports a failed language switch without leaving the desktop picker stuck", async () => {
  vi.mocked(invalidate).mockRejectedValueOnce(new Error("offline"));
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const { button, container } = await setup(1440);
  button("content-site-locale-menu").click();
  await tick();

  findLanguage(
    container.querySelector<HTMLElement>("#content-site-locale-menu")!,
    /한국어/
  ).click();

  await waitFor(() => expect(container.querySelector("#content-site-locale-menu")).toBeNull());
  expect(consoleError).toHaveBeenCalledWith(
    "content-site: failed to switch the interface language",
    expect.any(Error)
  );
  document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
});

describe("settings date and time formats", () => {
  afterEach(() => {
    document.cookie = "sekai_time_format=; Max-Age=0; Path=/";
    document.cookie = "sekai_date_format=; Max-Age=0; Path=/";
  });

  it("shows the saved formats at 1280px and saves a change to the shared cookies", async () => {
    const { button, container } = await setup(1280, "en", false, undefined, {
      timeFormat: "24",
      dateFormat: "mdy"
    });
    const id = "content-site-desktop-settings-menu";
    button(id).click();
    await tick();
    const panel = container.querySelector<HTMLElement>(`#${id}`)!;
    const time = within(panel).getByRole("group", { name: "shared.settings.timeFormat" });
    const date = within(panel).getByRole("group", { name: "shared.settings.dateFormat" });
    const option = (group: HTMLElement, name: string) =>
      within(group).getByRole<HTMLButtonElement>("button", { name });

    expect(option(time, "shared.settings.hour24").getAttribute("aria-pressed")).toBe("true");
    expect(option(date, "12/31/2026").getAttribute("aria-pressed")).toBe("true");

    option(time, "shared.settings.formatAuto").click();
    option(date, "31/12/2026").click();
    await tick();

    expect(option(time, "shared.settings.formatAuto").getAttribute("aria-pressed")).toBe("true");
    expect(option(date, "31/12/2026").getAttribute("aria-pressed")).toBe("true");
    expect(document.cookie).toContain("sekai_time_format=auto");
    expect(document.cookie).toContain("sekai_date_format=dmy");
  });

  it("keeps the saved and the changed format through a navigation and a language switch", async () => {
    const pageLoadData = {
      uiLocale: "en",
      siteVersion: "0.0.2",
      i18nMessages: {}
    } satisfies LayoutData;
    // The cookies hold a non-default format; the server rendered the defaults.
    const { button, container, rerender } = await setup(1280, "en", false, undefined, {
      timeFormat: "24",
      dateFormat: "mdy"
    });
    const id = "content-site-desktop-settings-menu";
    button(id).click();
    await tick();
    // Read the menu afresh each time: a language switch renders it again, in that language.
    const endsWith = (key: string) => (name: string) => name.endsWith(key);
    const option = (key: string) =>
      within(
        within(container.querySelector<HTMLElement>(`#${id}`)!).getByRole("group", {
          name: endsWith("shared.settings.timeFormat")
        })
      ).getByRole<HTMLButtonElement>("button", { name: endsWith(key) });
    const pressed = () =>
      ["shared.settings.formatAuto", "shared.settings.hour12", "shared.settings.hour24"].filter(
        (key) => option(key).getAttribute("aria-pressed") === "true"
      );
    expect(pressed()).toEqual(["shared.settings.hour24"]);

    // A client navigation hands the layout a new data object; the format read on mount stays.
    await rerender({ data: { ...pageLoadData } });
    expect(pressed()).toEqual(["shared.settings.hour24"]);

    option("shared.settings.hour12").click();
    await tick();
    // So does a language switch, which also brings new layout data.
    await rerender({ data: { ...pageLoadData, uiLocale: "ja-JP" } });
    expect(pressed()).toEqual(["shared.settings.hour12"]);
  });

  it("shows the formats as phone rows at 390px and saves a change to the shared cookies", async () => {
    const { button, container } = await setup(390, "en", false, undefined, {
      timeFormat: "24",
      dateFormat: "mdy"
    });
    const id = "content-site-mobile-settings-menu";
    button(id).click();
    await tick();
    const panel = container.querySelector<HTMLElement>(`#${id}`)!;
    const time = within(panel).getByRole("group", { name: "shared.settings.timeFormat" });
    const date = within(panel).getByRole<HTMLSelectElement>("combobox", {
      name: "shared.settings.dateFormat"
    });
    const option = (name: string) => within(time).getByRole<HTMLButtonElement>("button", { name });

    expect(option("shared.settings.hour24").getAttribute("aria-pressed")).toBe("true");
    expect(date.value).toBe("mdy");
    expect([...date.options].map((entry) => entry.textContent)).toContain("31/12/2026");

    option("shared.settings.formatAuto").click();
    await fireEvent.change(date, { target: { value: "dmy" } });
    await tick();

    expect(option("shared.settings.formatAuto").getAttribute("aria-pressed")).toBe("true");
    expect(date.value).toBe("dmy");
    expect(document.cookie).toContain("sekai_time_format=auto");
    expect(document.cookie).toContain("sekai_date_format=dmy");
  });
});

describe("settings content region", () => {
  const regionButtons = async (width: number, pageHtml?: string) => {
    const { button, container } = await setup(width, "en", false, pageHtml);
    const id =
      width < 640 ? "content-site-mobile-settings-menu" : "content-site-desktop-settings-menu";
    button(id).click();
    await tick();
    const panel = container.querySelector<HTMLElement>(`#${id}`)!;
    const region = (label: string) =>
      within(panel).getByRole<HTMLButtonElement>("button", { name: label });
    return { container, panel, region };
  };

  afterEach(() => {
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=; Max-Age=0; Path=/`;
  });

  it("marks the page's region and moves the page to the chosen one", async () => {
    appState.page.url = new URL("http://localhost/card/tw/42?tab=stats&page=3#skill");
    appState.page.route = { id: "/card/[region]/[id]" };
    appState.page.params = { region: "tw", id: "42" };
    const { panel, region } = await regionButtons(390);

    // The stored preference is JP, but the page shows TW.
    expect(region("TW").getAttribute("aria-pressed")).toBe("true");
    expect(region("JP").getAttribute("aria-pressed")).toBe("false");
    expect(within(panel).getByText("settings.gameContentRegionHint")).toBeTruthy();

    // Focus stays on the pressed button in the open menu.
    const english = region("EN");
    english.focus();
    english.click();
    await tick();

    expect(localStorage.getItem(PREFERRED_REGION_STORAGE_KEY)).toBe("en");
    // Without a rendered region switch, the route URL keeps the query but not the page or hash.
    expect(goto).toHaveBeenCalledTimes(1);
    expect(goto).toHaveBeenCalledWith("/card/en/42?tab=stats", { reset: false });
    expect(document.activeElement).toBe(english);
    // Only focus is kept: the new page still starts at the top.
    await waitFor(() => expect(window.scrollTo).toHaveBeenCalledWith(0, 0));
  });

  it("follows the page's own region link when the page renders one", async () => {
    appState.page.url = new URL("http://localhost/cards/jp?view=agenda&page=2");
    const { region } = await regionButtons(
      390,
      `<div data-region-switcher class="max-md:hidden">
        <a data-region-option data-region="en" href="/cards/en?view=agenda">EN</a>
      </div>`
    );

    region("EN").click();
    await tick();

    expect(goto).toHaveBeenCalledWith("/cards/en?view=agenda", { reset: false });
  });

  it("presses the page's own region button when it has no link", async () => {
    const pressed = vi.fn();
    const { container, region } = await regionButtons(
      1440,
      `<div data-region-switcher>
        <button type="button" data-region-option data-region="tw">TW</button>
      </div>`
    );
    container
      .querySelector('[data-region-switcher] [data-region="tw"]')!
      .addEventListener("click", pressed);

    region("TW").click();
    await tick();

    expect(pressed).toHaveBeenCalledTimes(1);
    expect(goto).not.toHaveBeenCalled();
  });

  it("marks the destination region while the switch is loading", async () => {
    appState.navigating.to = { params: { region: "kr" } };
    const { region } = await regionButtons(1440);

    expect(region("KR").getAttribute("aria-pressed")).toBe("true");
    expect(region("JP").getAttribute("aria-pressed")).toBe("false");
  });

  it("only saves the preference for the region the page already shows", async () => {
    appState.page.url = new URL("http://localhost/mysekai/fixtures/kr");
    appState.page.route = { id: "/mysekai/fixtures/[region]" };
    appState.page.params = { region: "kr" };
    const { region } = await regionButtons(1440);

    region("KR").click();
    await tick();

    expect(localStorage.getItem(PREFERRED_REGION_STORAGE_KEY)).toBe("kr");
    expect(goto).not.toHaveBeenCalled();
  });

  it("moves the home page to the chosen region's URL", async () => {
    appState.page.url = new URL("http://localhost/?region=en&spoiler=true");
    appState.page.route = { id: "/" };
    appState.page.params = {};
    const { region } = await regionButtons(1440);
    expect(region("EN").getAttribute("aria-pressed")).toBe("true");

    region("JP").click();
    await tick();

    expect(localStorage.getItem(PREFERRED_REGION_STORAGE_KEY)).toBe("jp");
    expect(goto).toHaveBeenCalledWith("/?spoiler=true", { reset: false });
  });

  it("only saves the preference on a route without a region", async () => {
    appState.page.url = new URL("http://localhost/updates");
    appState.page.route = { id: "/updates" };
    appState.page.params = {};
    const { panel, region } = await regionButtons(1440);
    expect(region("JP").getAttribute("aria-pressed")).toBe("true");
    expect(within(panel).queryByText("settings.gameContentRegionHint")).toBeNull();

    region("CN").click();
    await tick();

    expect(localStorage.getItem(PREFERRED_REGION_STORAGE_KEY)).toBe("cn");
    expect(region("CN").getAttribute("aria-pressed")).toBe("true");
    expect(goto).not.toHaveBeenCalled();
  });
});

describe("getting-started tour", () => {
  it.each(["/", "/event/jp/120"])("uses the same five steps on %s", async (pathname) => {
    appState.page.url = new URL(`http://localhost${pathname}`);
    const { props } = await setup(1440);
    expect(props.steps.map((step) => step.target)).toEqual([
      "navigation",
      "region",
      "content-display-spoiler",
      "appearance",
      undefined
    ]);
    const finish = props.steps[4]!;
    expect(finish.title).toBe("onboarding.steps.finish.title");
    // Home already shows what is on now, so only other pages offer the way there.
    expect(finish.link).toEqual(
      pathname === "/" ? undefined : { label: "onboarding.steps.finish.homeLink", href: "/" }
    );
    expect(props.finishLabel).toBe("onboarding.doneLabel");
    expect(props.skipLabel).toBe("onboarding.skipLabel");
  });

  it("points at the whole sidebar and both header buttons on a wide screen", async () => {
    const { props, prepare, openTour, container, button } = await setup(1440);
    await openTour();
    expect(props.steps[0]!.description).toBe("onboarding.steps.navigation.sidebarDescription");
    expect(props.steps[3]!.description).toBe("onboarding.steps.appearance.buttonsDescription");

    await prepare("navigation");
    expect(props.resolveTarget("navigation")).toEqual([
      container.querySelector("#content-site-drawer-panel")
    ]);
    await prepare("appearance");
    expect(props.resolveTarget("appearance")).toEqual([
      button("content-site-desktop-theme-menu"),
      button("content-site-locale-menu")
    ]);
    // The tour highlights the closed triggers without opening their menus.
    expect(container.querySelector("#content-site-desktop-theme-menu")).toBeNull();
    expect(container.querySelector("#content-site-locale-menu")).toBeNull();
    expect(props.fallbackFocus()).toBe(button("content-site-desktop-settings-menu"));
  });

  it("points at the menu button and bottom bar on a phone without opening the drawer", async () => {
    const { props, prepare, openTour, container, button } = await setup(390);
    await openTour();
    expect(props.steps[0]!.description).toBe("onboarding.steps.navigation.bottomBarDescription");
    expect(props.steps[3]!.description).toBe("onboarding.steps.appearance.buttonsDescription");
    const drawer = container.querySelector<HTMLInputElement>("#content-site-drawer")!;

    await prepare("navigation");
    expect(props.resolveTarget("navigation")).toEqual([
      container.querySelector('header button[aria-controls="content-site-drawer-panel"]'),
      container.querySelector('[data-onboarding-target="quick-navigation"]')
    ]);
    expect(drawer.checked).toBe(false);
    // The coach stays above the bottom bar the layout reports.
    const bar = container.querySelector<HTMLElement>(
      '[data-onboarding-target="quick-navigation"]'
    )!;
    vi.spyOn(bar, "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, window.innerHeight - 64, 390, 64)
    );
    expect(props.bottomReserve()).toBe(64);
    expect(props.progressLabel).toBe("onboarding.stepProgress");
    expect(props.spotlightLabel).toBe("onboarding.spotlightLabel");

    await prepare("appearance");
    const settings = button("content-site-mobile-settings-menu");
    const language = within(settings.closest<HTMLElement>(".sm\\:hidden")!).getByRole("button", {
      name: "shared.settings.switchInterfaceLanguage: English"
    });
    expect(props.resolveTarget("appearance")).toEqual([language, settings]);
    expect(settings.getAttribute("aria-expanded")).toBe("false");
    expect(props.fallbackFocus()).toBe(settings);
  });

  it("uses menu-only navigation copy between the bottom bar and the rail", async () => {
    const { props } = await setup(1100);
    expect(props.steps[0]!.description).toBe("onboarding.steps.navigation.menuDescription");
  });

  it.each([1440, 390])(
    "opens the settings panel only for the region and spoiler steps at %spx",
    async (width) => {
      const { prepare, openTour, button, props } = await setup(width);
      await openTour();
      const menuId =
        width < 640 ? "content-site-mobile-settings-menu" : "content-site-desktop-settings-menu";
      const savedPreferences = JSON.stringify({ ...localStorage });

      for (const target of ["region", "content-display-spoiler"]) {
        await prepare(target);
        expect(button(menuId).getAttribute("aria-expanded")).toBe("true");
        const resolved = props.resolveTarget(target) as HTMLElement;
        expect(document.getElementById(menuId)?.contains(resolved)).toBe(true);
      }
      await prepare("appearance");
      expect(button(menuId).getAttribute("aria-expanded")).toBe("false");
      await prepare("content-display-spoiler");
      props.onClose();
      await tick();
      expect(button(menuId).getAttribute("aria-expanded")).toBe("false");
      expect(JSON.stringify({ ...localStorage })).toBe(savedPreferences);
    }
  );

  it("keeps the last requested open/closed state during fast next/back preparation", async () => {
    const { prepare, button, openTour } = await setup(1440);
    await openTour();
    const trigger = button("content-site-desktop-settings-menu");
    await Promise.all([prepare("region"), prepare("appearance")]);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await Promise.all([prepare("appearance"), prepare("region")]);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });

  it("closes and marks the tour seen when the route changes mid-tour", async () => {
    const { props, openTour } = await setup(1440);
    await openTour();
    const scrollTo = vi.mocked(window.scrollTo);
    scrollTo.mockClear();

    navigationCallbacks.forEach((callback) =>
      callback({ type: "popstate", shallow: false, willUnload: false })
    );
    await tick();

    expect(props.open).toBe(false);
    expect(writeSeen).toHaveBeenCalledTimes(1);
    // The previous page's scroll position is not pushed onto the next page.
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("ignores a shallow goto while the tour is open", async () => {
    const { props, openTour } = await setup(1440);
    await openTour();
    navigationCallbacks.forEach((callback) =>
      callback({ type: "goto", shallow: true, willUnload: false })
    );
    await tick();
    expect(props.open).toBe(true);
    expect(writeSeen).not.toHaveBeenCalled();
  });
});

describe("getting-started invitation", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const invitationRegion = () =>
    document.querySelector<HTMLElement>("[data-onboarding-invitation-region]")!;
  const showInvitation = async () => {
    await vi.advanceTimersByTimeAsync(1500);
    return screen.findByRole("region", { name: "onboarding.invitation.title" });
  };

  it("appears after a short delay in a polite live region without taking focus", async () => {
    const { props } = await setup(1440);
    const live = invitationRegion().querySelector<HTMLElement>('[aria-live="polite"]')!;
    expect(live).not.toBeNull();
    expect(live.textContent?.trim()).toBe("");
    const focused = document.activeElement;

    await vi.advanceTimersByTimeAsync(1400);
    expect(live.textContent?.trim()).toBe("");
    const invitation = await showInvitation();

    // The live region announces only the text; the card and its buttons sit outside it.
    expect(live.textContent).toContain("onboarding.invitation.title");
    expect(live.textContent).toContain("onboarding.invitation.message");
    expect(live.querySelector("button")).toBeNull();
    expect(live.contains(invitation)).toBe(false);
    expect(invitation.textContent).toContain("onboarding.invitation.message");
    expect(document.activeElement).toBe(focused);
    expect(props.open).toBe(false);
  });

  it("never appears once the tour was seen", async () => {
    onboardingState.seen = true;
    await setup(1440);
    await vi.advanceTimersByTimeAsync(3000);
    expect(screen.queryByRole("region", { name: "onboarding.invitation.title" })).toBeNull();
  });

  it("starts the tour at the first step from Start", async () => {
    const { props } = await setup(390);
    const invitation = await showInvitation();
    within(invitation).getByRole("button", { name: "onboarding.invitation.startLabel" }).click();
    await tick();

    expect(props.open).toBe(true);
    expect(screen.queryByRole("region", { name: "onboarding.invitation.title" })).toBeNull();
    expect(writeSeen).not.toHaveBeenCalled();
  });

  it.each(["onboarding.invitation.laterLabel", "onboarding.invitation.closeLabel"])(
    "remembers the choice and hides through %s",
    async (name) => {
      const { props, button } = await setup(1440);
      const invitation = await showInvitation();
      const control = within(invitation).getByRole("button", { name });
      control.focus();
      control.click();
      await tick();

      expect(writeSeen).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole("region", { name: "onboarding.invitation.title" })).toBeNull();
      expect(props.open).toBe(false);
      // Focus moves to where the tour can be replayed instead of being lost.
      await waitFor(() =>
        expect(document.activeElement).toBe(button("content-site-desktop-settings-menu"))
      );
    }
  );

  it("never moves when the back-to-top button appears; the root mark lifts that button", async () => {
    await setup(390);
    const invitation = await showInvitation();
    const className = invitation.className;
    const style = invitation.getAttribute("style");

    const scrollY = vi.spyOn(window, "scrollY", "get").mockReturnValue(600);
    window.dispatchEvent(new Event("scroll"));
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "backToTopLabel" })).toBeTruthy()
    );
    expect(invitation.className).toBe(className);
    expect(invitation.getAttribute("style")).toBe(style);
    // app.css raises `.content-site-back-to-top` above the card under this root attribute.
    expect(document.documentElement.hasAttribute("data-onboarding-invitation")).toBe(true);
    expect(
      screen
        .getByRole("button", { name: "backToTopLabel" })
        .classList.contains("content-site-back-to-top")
    ).toBe(true);
    scrollY.mockRestore();
  });

  it("keeps only the title visible in the phone row, with the message still described", async () => {
    await setup(390);
    const invitation = await showInvitation();
    const message = invitation.querySelector<HTMLElement>(
      `#${invitation.getAttribute("aria-describedby")}`
    )!;
    expect(message.textContent?.trim()).toBe("onboarding.invitation.message");
    expect(message.classList.contains("sr-only")).toBe(true);
    expect(message.classList.contains("lg:not-sr-only")).toBe(true);
  });

  it("marks the root while it shows, so the page can scroll clear of it", async () => {
    await setup(390);
    expect(document.documentElement.hasAttribute("data-onboarding-invitation")).toBe(false);
    const invitation = await showInvitation();
    expect(document.documentElement.hasAttribute("data-onboarding-invitation")).toBe(true);

    within(invitation).getByRole("button", { name: "onboarding.invitation.closeLabel" }).click();
    await waitFor(() =>
      expect(document.documentElement.hasAttribute("data-onboarding-invitation")).toBe(false)
    );
  });

  it("does not appear while the tour is open or after it ends", async () => {
    const { props, openTour } = await setup(1440);
    await openTour();
    await vi.advanceTimersByTimeAsync(1500);
    expect(screen.queryByRole("region", { name: "onboarding.invitation.title" })).toBeNull();
    props.onComplete();
    await tick();
    expect(writeSeen).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1500);
    expect(screen.queryByRole("region", { name: "onboarding.invitation.title" })).toBeNull();
  });
});

describe("site update notice after onboarding", () => {
  afterEach(() => {
    vi.useRealTimers();
  });

  it.each(["tour", "invitation"])(
    "waits for the next page load after the %s is dismissed",
    async (path) => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      onboardingState.seenVersion = "0.0.1";
      const { props, openTour } = await setup(1440);
      if (path === "tour") {
        await openTour();
        props.onComplete();
      } else {
        await vi.advanceTimersByTimeAsync(1500);
        const invitation = await screen.findByRole("region", {
          name: "onboarding.invitation.title"
        });
        within(invitation)
          .getByRole("button", { name: "onboarding.invitation.laterLabel" })
          .click();
      }
      await tick();
      expect(writeSeen).toHaveBeenCalledTimes(1);
      expect(screen.queryByText("updates.notice.title")).toBeNull();

      // The next page load reads the stored flag and shows the notice.
      cleanup();
      onboardingState.seen = true;
      await setup(1440);
      expect(await screen.findByText("updates.notice.title")).toBeTruthy();
    }
  );
});

describe("first-visit prompts", () => {
  beforeEach(() => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const invitationShown = async () => {
    await vi.advanceTimersByTimeAsync(1500);
    await tick();
    return screen.queryByRole("region", { name: "onboarding.invitation.title" });
  };

  it("shows a brand-new visitor only the invitation and treats this version as seen", async () => {
    await setup(1440);
    expect(writeSeenVersion).toHaveBeenCalledExactlyOnceWith("0.0.2");
    const invitation = await invitationShown();
    expect(invitation).not.toBeNull();
    expect(screen.queryByText("updates.notice.title")).toBeNull();

    within(invitation!).getByRole("button", { name: "onboarding.invitation.laterLabel" }).click();
    await tick();

    // The next visit has nothing new to announce for the same version.
    cleanup();
    onboardingState.seen = true;
    onboardingState.seenVersion = "0.0.2";
    await setup(1440);
    expect(await invitationShown()).toBeNull();
    expect(screen.queryByText("updates.notice.title")).toBeNull();
  });

  it("shows a returning visitor the notice once a newer version ships", async () => {
    onboardingState.seen = true;
    onboardingState.seenVersion = "0.0.1";
    await setup(1440);

    expect(await screen.findByText("updates.notice.title")).toBeTruthy();
    expect(await invitationShown()).toBeNull();
    expect(writeSeenVersion).not.toHaveBeenCalled();
  });

  it("shows only the invitation when both would qualify, keeping the notice for later", async () => {
    onboardingState.seenVersion = "0.0.1";
    await setup(1440);

    expect(await invitationShown()).not.toBeNull();
    expect(screen.queryByText("updates.notice.title")).toBeNull();
    // The older seen version stays, so a later visit still gets the notice.
    expect(writeSeenVersion).not.toHaveBeenCalled();
  });

  it("shows the notice to a visitor who saw the tour but has no stored version", async () => {
    onboardingState.seen = true;
    await setup(1440);

    expect(await screen.findByText("updates.notice.title")).toBeTruthy();
    expect(await invitationShown()).toBeNull();
    expect(writeSeenVersion).not.toHaveBeenCalled();
  });

  it("falls back to a quiet first visit when storage throws", async () => {
    onboardingState.realStorage = true;
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    const setItem = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    await setup(1440);

    expect(setItem).toHaveBeenCalledWith("content_site_seen_version", "0.0.2");
    const invitation = await invitationShown();
    expect(invitation).not.toBeNull();
    expect(screen.queryByText("updates.notice.title")).toBeNull();

    // The failed write cannot stop this page's dismissal.
    within(invitation!).getByRole("button", { name: "onboarding.invitation.laterLabel" }).click();
    await tick();
    expect(screen.queryByRole("region", { name: "onboarding.invitation.title" })).toBeNull();
    expect(screen.queryByText("updates.notice.title")).toBeNull();
  });

  it("respects a stored tour and notice dismissal", async () => {
    onboardingState.seen = true;
    onboardingState.seenVersion = "0.0.2";
    await setup(1440);

    expect(await invitationShown()).toBeNull();
    expect(screen.queryByText("updates.notice.title")).toBeNull();
    expect(writeSeenVersion).not.toHaveBeenCalled();
    expect(writeSeen).not.toHaveBeenCalled();
  });
});

describe("deployment update prompt", () => {
  it("waits while the first-visit invitation is pending or shown", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      appState.updated.current = true;
      const fetchVersion = vi.fn(async () =>
        Response.json({ version: "next-build" }, { status: 200 })
      );
      vi.stubGlobal("fetch", fetchVersion);
      await setup(1440);

      await waitFor(() => expect(fetchVersion).toHaveBeenCalled());
      await vi.advanceTimersByTimeAsync(1500);
      const invitation = await screen.findByRole("region", {
        name: "onboarding.invitation.title"
      });
      expect(screen.queryByText("updates.deployment.title")).toBeNull();

      within(invitation).getByRole("button", { name: "onboarding.invitation.laterLabel" }).click();
      expect(await screen.findByText("updates.deployment.title")).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it("waits for the tour started from the invitation to end", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      appState.updated.current = true;
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => Response.json({ version: "next-build" }, { status: 200 }))
      );
      const { props } = await setup(1440);
      await vi.advanceTimersByTimeAsync(1500);
      const invitation = await screen.findByRole("region", {
        name: "onboarding.invitation.title"
      });
      within(invitation).getByRole("button", { name: "onboarding.invitation.startLabel" }).click();
      await tick();
      expect(props.open).toBe(true);
      await vi.advanceTimersByTimeAsync(100);
      expect(screen.queryByText("updates.deployment.title")).toBeNull();

      props.onComplete();
      expect(await screen.findByText("updates.deployment.title")).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  const renderReturningVisitor = () => {
    onboardingState.seen = true;
    onboardingState.seenVersion = "0.0.1";
    return render(Layout, {
      data: {
        uiLocale: "en",
        siteVersion: "0.0.2",
        i18nMessages: {}
      } satisfies LayoutData,
      children: createRawSnippet(() => ({ render: () => "<div></div>" }))
    });
  };

  it("announces a detected deployment in a live region that exists beforehand", async () => {
    appState.updated.current = true;
    let respond: (response: Response) => void = () => {};
    const fetchVersion = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          respond = resolve;
        })
    );
    vi.stubGlobal("fetch", fetchVersion);

    const { container } = renderReturningVisitor();

    const region = container.querySelector<HTMLElement>("[data-deployment-update-region]");
    expect(region?.getAttribute("role")).toBe("status");
    await waitFor(() => expect(fetchVersion).toHaveBeenCalledTimes(1));
    expect(region?.textContent?.trim()).toBe("");
    expect(fetchVersion).toHaveBeenCalledWith("/_app/version.json", { cache: "no-store" });

    respond(new Response(JSON.stringify({ version: "next-build" }), { status: 200 }));

    const title = await screen.findByText("updates.deployment.title");
    expect(region?.contains(title)).toBe(true);
    expect(title.closest("section")?.hasAttribute("role")).toBe(false);
    expect(screen.getByRole("button", { name: "updates.deployment.reloadLabel" })).toBeTruthy();
    expect(screen.queryByText("updates.notice.title")).toBeNull();

    screen.getByRole("button", { name: "updates.deployment.dismissLabel" }).click();
    await waitFor(() => expect(screen.queryByText("updates.deployment.title")).toBeNull());
    expect(localStorage.getItem("content_site_dismissed_deployment")).toBe("next-build");
    expect(screen.queryByText("updates.notice.title")).toBeNull();
    expect(container.querySelector("[data-deployment-update-region]")).toBe(region);
  });

  it("keeps the curated notice when the deployment check fails", async () => {
    const failingFetch = vi.fn(async () => {
      throw new TypeError("Failed to fetch");
    });
    vi.stubGlobal("fetch", failingFetch);
    appState.updated.current = true;

    renderReturningVisitor();

    await waitFor(() => expect(failingFetch).toHaveBeenCalledTimes(1));
    // Let the rejected request settle before checking that nothing changed.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await tick();

    const curatedTitle = await screen.findByText("updates.notice.title");
    expect(curatedTitle.closest("section")?.getAttribute("role")).toBe("alert");
    expect(screen.queryByText("updates.deployment.title")).toBeNull();
  });
});

describe("curated site update notice placement", () => {
  const layoutData = {
    uiLocale: "en",
    siteVersion: "0.0.2",
    i18nMessages: {}
  } satisfies LayoutData;
  const prepareReturningVisitor = () => {
    onboardingState.seen = true;
    onboardingState.seenVersion = "0.0.1";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("{}", { status: 404 }))
    );
  };
  const renderReturningVisitor = () => {
    prepareReturningVisitor();
    return render(Layout, {
      data: layoutData,
      children: createRawSnippet(() => ({ render: () => "<div data-test-page></div>" }))
    });
  };

  it("draws the notice above the page content on other routes", async () => {
    renderReturningVisitor();

    const title = await screen.findByText("updates.notice.title");
    const page = document.querySelector("[data-test-page]")!;
    expect(title.compareDocumentPosition(page) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("leaves the notice to the home page on the home route", async () => {
    appState.page.url = new URL("http://localhost/");
    renderReturningVisitor();

    await waitFor(() => expect(document.querySelector("[data-test-page]")).toBeTruthy());
    // Let onMount read the seen version, which shows the notice on other routes.
    await new Promise((resolve) => setTimeout(resolve, 0));
    await tick();
    expect(screen.queryByText("updates.notice.title")).toBeNull();
  });

  it("shows the notice once, inside the home page, through the real context", async () => {
    appState.page.url = new URL("http://localhost/");
    prepareReturningVisitor();
    render(LayoutWithHomeSiteUpdateNotice, { data: layoutData });

    const title = await screen.findByText("updates.notice.title");
    expect(document.querySelector("[data-test-page]")?.contains(title)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    await tick();
    expect(screen.getAllByText("updates.notice.title")).toHaveLength(1);
  });

  it("draws the notice itself when the home route shows an error page", async () => {
    appState.page.url = new URL("http://localhost/");
    appState.page.error = new Error("Not found");
    renderReturningVisitor();

    expect(await screen.findByText("updates.notice.title")).toBeTruthy();
  });
});

describe("more sites sidebar group", () => {
  const sidebarPanel = (): HTMLElement => document.getElementById("content-site-drawer-panel")!;

  it("lists every configured sister-site entry as an external link after the other groups", async () => {
    publicEnv.PUBLIC_MEDIA_LAB_SITE_BASE_URL = "https://media.example.test/";
    publicEnv.PUBLIC_TOOLS_SITE_BASE_URL = "https://tools.example.test";
    await setup(1440);

    const groupRows = [...sidebarPanel().querySelectorAll('[data-sidebar-group="moreSites"]')];
    expect(groupRows[0]?.textContent?.trim()).toBe("shared.shell.moreSites");
    expect(sidebarPanel().querySelector("ul > li:last-child")).toBe(groupRows.at(-1));

    const links = groupRows.flatMap((row) => [...row.querySelectorAll("a")]);
    expect(links.map((link) => [link.textContent?.trim(), link.getAttribute("href")])).toEqual([
      ["shared.shell.storyReader", "https://media.example.test/story-reader"],
      ["navigation.live2d", "https://media.example.test/live2d"],
      ["navigation.chibi", "https://media.example.test/chibi"],
      ["shared.shell.eventTracker", "https://tools.example.test/tracker/jp"],
      ["shared.shell.musicRecommender", "https://tools.example.test/music-recommender"]
    ]);
    for (const link of links) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("aria-label")).toBe(
        `${link.textContent?.trim()} (shared.shell.opensInNewWindow)`
      );
    }
  });

  it("shows only the entries whose site is configured", async () => {
    publicEnv.PUBLIC_TOOLS_SITE_BASE_URL = "https://tools.example.test";
    await setup(1440);

    const links = [...sidebarPanel().querySelectorAll('[data-sidebar-group="moreSites"] a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      "shared.shell.eventTracker",
      "shared.shell.musicRecommender"
    ]);
  });

  it("omits the whole group when no sister site is configured", async () => {
    await setup(1440);

    expect(screen.queryByText("shared.shell.moreSites")).toBeNull();
    expect(sidebarPanel().querySelector('[data-sidebar-group="moreSites"]')).toBeNull();
  });
});

describe("visitor-neutral server render", () => {
  afterEach(() => {
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=; Max-Age=0; Path=/`;
  });

  it("loads the global notices once per page load and shows them", async () => {
    fetchGlobalNotices.mockResolvedValueOnce([
      { id: "maintenance", version: 1, severity: "info", title: "Maintenance", message: "Soon" }
    ]);
    const { rerender } = await setup(1440);

    expect(await screen.findByText("Maintenance")).toBeTruthy();
    expect(fetchGlobalNotices).toHaveBeenCalledTimes(1);
    expect(fetchGlobalNotices).toHaveBeenCalledWith("/api", expect.any(Function));

    await rerender({ data: { uiLocale: "en", siteVersion: "0.0.2", i18nMessages: {} } });
    expect(fetchGlobalNotices).toHaveBeenCalledTimes(1);
  });

  it("hands the collapsed rail from the head script's mark to the shell", async () => {
    document.documentElement.setAttribute("data-sidebar-collapsed", "");
    const { container } = await setup(1440, "en", true);

    const rail = container.querySelector<HTMLElement>("#content-site-drawer-panel")!;
    expect(rail.hasAttribute("data-collapsed")).toBe(true);
    expect(document.documentElement.hasAttribute("data-sidebar-collapsed")).toBe(false);
  });

  it("links the sidebar to the saved region after mount, home included", async () => {
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=kr; Path=/`;
    appState.page.url = new URL("http://localhost/updates");
    appState.page.route = { id: "/updates" };
    appState.page.params = {};
    const { container } = await setup(1440);
    const rail = container.querySelector<HTMLElement>("#content-site-drawer-panel")!;

    await waitFor(() =>
      expect(
        within(rail).getByRole("link", { name: "navigation.cards" }).getAttribute("href")
      ).toBe("/cards/kr")
    );
    expect(within(rail).getByRole("link", { name: "shared.shell.home" }).getAttribute("href")).toBe(
      "/?region=kr"
    );
  });

  it("links the sidebar to the region in the home page's URL", async () => {
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=kr; Path=/`;
    appState.page.url = new URL("http://localhost/?region=en");
    appState.page.route = { id: "/" };
    appState.page.params = {};
    const { container } = await setup(1440);
    const rail = container.querySelector<HTMLElement>("#content-site-drawer-panel")!;

    expect(within(rail).getByRole("link", { name: "navigation.cards" }).getAttribute("href")).toBe(
      "/cards/en"
    );
    // A region named in the URL wins for this view and does not change the saved one.
    expect(goto).not.toHaveBeenCalled();
  });

  it("moves a home page without a region parameter to the saved region", async () => {
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=kr; Path=/`;
    appState.page.url = new URL("http://localhost/");
    appState.page.route = { id: "/" };
    appState.page.params = {};
    await setup(1440);

    await waitFor(() =>
      expect(goto).toHaveBeenCalledWith(new URL("http://localhost/?region=kr"), {
        replace: true,
        reset: false
      })
    );
  });
});
