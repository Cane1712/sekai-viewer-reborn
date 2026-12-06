import { cleanup, render, screen, waitFor, within } from "@testing-library/svelte";
import { createRawSnippet, flushSync, tick } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { refreshAll } from "$app/navigation";
import Layout from "./+layout.svelte";
import LayoutWithHomeSiteUpdateNotice from "#lib/test/LayoutWithHomeSiteUpdateNotice.svelte";
import type { LayoutData } from "./$types";

type TourProps = {
  open: boolean;
  steps: readonly { target: string }[];
  onStepChange: (index: number) => Promise<void>;
  resolveTarget: (target: string) => HTMLElement | readonly HTMLElement[] | null;
  onClose: () => void;
};
const tour = vi.hoisted(() => ({ props: null as TourProps | null }));
const appState = vi.hoisted(() => ({
  updated: { current: false },
  page: { url: new URL("http://localhost/cards/jp"), error: null as Error | null }
}));
const onboardingState = vi.hoisted(() => ({ seen: false, seenVersion: null as string | null }));
const publicEnv = vi.hoisted(() => ({
  PUBLIC_MEDIA_LAB_SITE_BASE_URL: "",
  PUBLIC_TOOLS_SITE_BASE_URL: ""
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

vi.mock("#lib/components/OnboardingDialog.svelte", () => ({
  default: (_anchor: unknown, props: TourProps) => {
    tour.props = props;
    return {};
  }
}));
vi.mock("$app/state", () => ({
  navigating: { to: null },
  page: appState.page,
  updated: appState.updated
}));
vi.mock("$app/navigation", () => ({
  beforeNavigate: vi.fn(),
  goto: vi.fn(),
  refreshAll: vi.fn()
}));
vi.mock("$app/paths", () => ({ asset: (path: string) => path, resolve: (path: string) => path }));
vi.mock("#lib/onboarding.js", () => ({
  readOnboardingSeen: () => onboardingState.seen,
  readSeenSiteVersion: () => onboardingState.seenVersion,
  writeOnboardingSeen: vi.fn(),
  writeSeenSiteVersion: vi.fn()
}));
vi.mock("#lib/i18n/runtime.js", async () => {
  const { readable } = await import("svelte/store");
  return {
    // French marks its keys so a test can tell refreshed labels from stale ones.
    createI18nTranslator: (locale: string) => (key: string) =>
      locale === "fr" ? `fr:${key}` : key,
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
beforeEach(() => {
  tour.props = null;
  appState.updated.current = false;
  appState.page.url = new URL("http://localhost/cards/jp");
  appState.page.error = null;
  onboardingState.seen = false;
  onboardingState.seenVersion = null;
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
  sidebarCollapsed = false
) => {
  viewport = width;
  const result = render(Layout, {
    data: {
      uiLocale,
      preferredRegion: "jp",
      siteVersion: "0.0.2",
      sidebarCollapsed,
      i18nMessages: {},
      globalNotices: []
    } satisfies LayoutData,
    children: createRawSnippet(() => ({ render: () => "<div></div>" }))
  });
  await waitFor(() => expect(tour.props?.open).toBe(true));
  const props = tour.props!;
  const prepare = (target: string) => {
    const index = props.steps.findIndex((step) => step.target === target);
    expect(index).toBeGreaterThanOrEqual(0);
    return props.onStepChange(index);
  };
  const button = (id: string) =>
    result.container.querySelector<HTMLButtonElement>(`button[aria-controls="${id}"]`)!;
  return { ...result, props, prepare, button };
};

it("sets the document language and direction for an RTL locale", async () => {
  await setup(1440, "ar");

  await waitFor(() => {
    expect(document.documentElement.lang).toBe("ar");
    expect(document.documentElement.dir).toBe("rtl");
  });
});

it("renders the saved collapsed rail and shows the full rail during the tour", async () => {
  const { props, container } = await setup(1440, "en", true);
  const rail = container.querySelector<HTMLElement>("#content-site-drawer-panel")!;

  // The tour opens on a first visit and points at sidebar groups, so it gets labels.
  expect(rail.hasAttribute("data-collapsed")).toBe(false);
  expect(screen.getByRole("button", { name: "aria.collapseSidebar" })).toBeTruthy();

  props.onClose();
  await tick();

  expect(rail.hasAttribute("data-collapsed")).toBe(true);
  const toggle = screen.getByRole("button", { name: "aria.expandSidebar" });
  expect(toggle.getAttribute("aria-expanded")).toBe("false");
  expect(within(rail).getByRole("link", { name: "navigation.cards" })).toBeTruthy();
});

it("measures a desktop tour step only after the expanding rail settles", async () => {
  const { prepare, container } = await setup(1440, "en", true);
  const panel = container.querySelector<HTMLElement>("#content-site-drawer-panel")!;
  let finishWidth = () => {};
  const finished = new Promise<void>((resolve) => {
    finishWidth = resolve;
  });
  Object.defineProperty(panel, "getAnimations", { value: () => [{ finished }] });
  let prepared = false;

  const step = prepare("sidebar-library").then(() => {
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
  const { props } = await setup(1440);
  props.onClose();
  await tick();

  screen.getByRole("button", { name: "aria.collapseSidebar" }).click();
  await tick();

  expect(cookieWrites).toContain(
    "content_site_sidebar_collapsed=1; Path=/; Max-Age=31536000; SameSite=Lax"
  );
});

it("hosts the searchable language picker in a bounded desktop popover", async () => {
  const { props, button, container } = await setup(1440);
  props.onClose();
  await tick();
  const trigger = button("content-site-locale-menu");
  trigger.click();
  await tick();

  const menu = container.querySelector<HTMLElement>("#content-site-locale-menu")!;
  expect(menu.getAttribute("role")).toBe("dialog");
  expect(menu.classList.contains("w-[min(40rem,calc(100vw-2rem))]")).toBe(true);
  expect(menu.classList.contains("max-h-[calc(100dvh-6rem)]")).toBe(true);
  expect(menu.classList.contains("overflow-y-auto")).toBe(true);
  expect(menu.classList.contains("overflow-x-hidden")).toBe(true);
  const search = within(menu).getByRole("combobox", { name: "settings.searchLanguages" });
  expect(document.activeElement).toBe(search);
  const allLanguages = within(menu).getByRole("group", { name: "settings.allLanguages" });
  const options = within(allLanguages).getAllByRole("option");
  expect(options).toHaveLength(29);
  expect(options.at(-1)?.textContent).toContain("繁體中文");
  expect(within(allLanguages).getByRole("option", { selected: true }).dataset.locale).toBe("en");

  document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  await tick();
  expect(container.querySelector("#content-site-locale-menu")).toBeNull();
  expect(document.activeElement).toBe(trigger);
});

it("applies a language chosen in the desktop picker and closes it", async () => {
  const { props, button, container } = await setup(1440);
  props.onClose();
  await tick();
  button("content-site-locale-menu").click();
  await tick();

  const menu = container.querySelector<HTMLElement>("#content-site-locale-menu")!;
  within(menu)
    .getAllByRole("option", { name: /日本語/ })[0]!
    .click();

  await waitFor(() => expect(refreshAll).toHaveBeenCalledTimes(1));
  expect(document.cookie).toContain("content_site_ui_locale=ja-JP");
  await waitFor(() => expect(container.querySelector("#content-site-locale-menu")).toBeNull());
  document.cookie = "content_site_ui_locale=; Max-Age=0; Path=/";
});

it("opens the mobile language dialog from one settings row and closes it on selection", async () => {
  const { props, button, container } = await setup(390);
  props.onClose();
  await tick();
  button("content-site-mobile-settings-menu").click();
  await tick();

  const panel = container.querySelector<HTMLElement>("#content-site-mobile-settings-menu")!;
  expect(within(panel).queryAllByRole("option")).toHaveLength(0);
  const row = panel.querySelector<HTMLButtonElement>('[data-onboarding-target="language"]')!;
  expect(row.textContent).toContain("settings.interfaceLanguage");
  expect(row.textContent).toContain("English");
  row.click();
  await tick();

  const dialog = container.querySelector("dialog")!;
  // Mounted outside the sm:hidden settings subtree.
  expect(dialog.closest(".sm\\:hidden")).toBeNull();
  expect(dialog.open).toBe(true);
  expect(row.getAttribute("aria-expanded")).toBe("true");
  within(dialog)
    .getAllByRole("option", { name: /Deutsch/ })[0]!
    .click();
  await tick();

  expect(dialog.open).toBe(false);
  await waitFor(() => expect(refreshAll).toHaveBeenCalledTimes(1));
  expect(container.querySelector("#content-site-mobile-settings-menu")).not.toBeNull();
  document.cookie = "content_site_ui_locale=; Max-Age=0; Path=/";
});

it("keeps the mobile settings open and refocuses the row after a tapped language", async () => {
  const { props, button, container } = await setup(390);
  props.onClose();
  await tick();
  button("content-site-mobile-settings-menu").click();
  await tick();
  const row = container.querySelector<HTMLButtonElement>(
    '#content-site-mobile-settings-menu [data-onboarding-target="language"]'
  )!;
  row.click();
  await tick();
  const option = within(container.querySelector("dialog")!).getAllByRole("option", {
    name: /Deutsch/
  })[0]!;

  // A browser runs a microtask checkpoint between listeners, so Svelte has
  // already unmounted the chosen option when its click reaches the document.
  document.body.addEventListener("click", () => flushSync(), { once: true });
  option.click();
  expect(option.isConnected).toBe(false);

  await waitFor(() => expect(document.activeElement).toBe(row));
  expect(container.querySelector("#content-site-mobile-settings-menu")).not.toBeNull();
  expect(row.textContent).toContain("Deutsch");
  document.cookie = "content_site_ui_locale=; Max-Age=0; Path=/";
});

it("refreshes every settings label, including ongoing-first, after a language switch", async () => {
  const { props, button, container } = await setup(1440);
  props.onClose();
  await tick();
  button("content-site-locale-menu").click();
  await tick();
  within(container.querySelector<HTMLElement>("#content-site-locale-menu")!)
    .getAllByRole("option", { name: /Français/ })[0]!
    .click();
  await waitFor(() => expect(container.querySelector("#content-site-locale-menu")).toBeNull());

  button("content-site-desktop-settings-menu").click();
  await tick();
  const settings = container.querySelector<HTMLElement>("#content-site-desktop-settings-menu")!;
  await waitFor(() =>
    expect(
      within(settings).getByRole("checkbox", { name: "fr:settings.ongoingFirst" })
    ).toBeTruthy()
  );
  document.cookie = "content_site_ui_locale=; Max-Age=0; Path=/";
});

it("reports a failed language switch without leaving the desktop picker stuck", async () => {
  vi.mocked(refreshAll).mockRejectedValueOnce(new Error("offline"));
  const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
  const { props, button, container } = await setup(1440);
  props.onClose();
  await tick();
  button("content-site-locale-menu").click();
  await tick();

  within(container.querySelector<HTMLElement>("#content-site-locale-menu")!)
    .getAllByRole("option", { name: /Deutsch/ })[0]!
    .click();

  await waitFor(() => expect(container.querySelector("#content-site-locale-menu")).toBeNull());
  expect(consoleError).toHaveBeenCalledWith(
    "content-site: failed to switch the interface language",
    expect.any(Error)
  );
  document.cookie = "content_site_ui_locale=; Max-Age=0; Path=/";
});

describe.each([1440, 390])("layout appearance/language tour at %spx", (width) => {
  it("orders real closed triggers before their open option groups, in both directions", async () => {
    const { props, prepare, button, container } = await setup(width);
    const mobile = width < 640;
    const mobileId = "content-site-mobile-settings-menu";
    const themeId = "content-site-desktop-theme-menu";
    const languageId = "content-site-locale-menu";
    const sequence = props.steps.map((step) => step.target);
    const start = sequence.indexOf("content-display-ongoing-first");
    expect(sequence.slice(start, start + 5)).toEqual([
      "content-display-ongoing-first",
      "theme-trigger",
      "theme",
      "language-trigger",
      "language"
    ]);
    const savedPreferences = JSON.stringify({ ...localStorage });

    for (const kind of ["theme", "language"]) {
      const menuId = mobile ? mobileId : kind === "theme" ? themeId : languageId;
      const trigger = button(menuId);
      await prepare(`${kind}-trigger`);
      expect(props.resolveTarget(`${kind}-trigger`)).toBe(trigger);
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
      expect(container.querySelector(`[id="${menuId}"]`)).toBeNull();
      await prepare(kind);
      expect(trigger.getAttribute("aria-expanded")).toBe("true");
      const menu = container.querySelector(`[id="${menuId}"]`)!;
      const options = props.resolveTarget(kind) as HTMLElement;
      expect(menu === options || menu.contains(options)).toBe(true);
      if (kind === "theme") {
        expect(options.querySelectorAll("button:not(:disabled)").length).toBeGreaterThan(1);
      } else if (mobile) {
        // One settings row opens the language dialog.
        expect(options.matches("button[aria-haspopup='dialog']:not(:disabled)")).toBe(true);
      } else {
        expect(options.querySelectorAll('[role="option"]').length).toBeGreaterThan(1);
        // The tour highlights the open picker without moving focus into it.
        expect(options.contains(document.activeElement)).toBe(false);
      }
      await prepare(`${kind}-trigger`);
      expect(trigger.getAttribute("aria-expanded")).toBe("false");
      expect(container.querySelector(`[id="${menuId}"]`)).toBeNull();
    }

    // Back from the language entry restores appearance options, not language options.
    await prepare("language-trigger");
    await prepare("theme");
    expect(button(mobile ? mobileId : themeId).getAttribute("aria-expanded")).toBe("true");
    if (!mobile) expect(button(languageId).getAttribute("aria-expanded")).toBe("false");
    props.onClose();
    await tick();
    expect(button(mobile ? mobileId : themeId).getAttribute("aria-expanded")).toBe("false");
    expect(JSON.stringify({ ...localStorage })).toBe(savedPreferences);
  });

  it("keeps the last requested open/closed state during fast next/back preparation", async () => {
    const { prepare, button } = await setup(width);
    const trigger = button(
      width < 640 ? "content-site-mobile-settings-menu" : "content-site-desktop-theme-menu"
    );
    await Promise.all([prepare("theme"), prepare("theme-trigger")]);
    expect(trigger.getAttribute("aria-expanded")).toBe("false");
    await Promise.all([prepare("theme-trigger"), prepare("theme")]);
    expect(trigger.getAttribute("aria-expanded")).toBe("true");
  });
});

it("does not resume stale drawer scrolling after a later trigger step", async () => {
  const { prepare, container } = await setup(390);
  const panel = container.querySelector<HTMLElement>("#content-site-drawer-panel")!;
  let finishEntry = () => {};
  const finished = new Promise<void>((resolve) => {
    finishEntry = resolve;
  });
  Object.defineProperty(panel, "getAnimations", { value: () => [{ finished }] });
  const earlierStep = prepare("sidebar-library");
  await tick();
  await prepare("theme-trigger");
  const scroller = panel.parentElement!;
  scroller.scrollTop = 37;
  finishEntry();
  await earlierStep;
  expect(scroller.scrollTop).toBe(37);
});

describe("deployment update prompt", () => {
  const renderReturningVisitor = () => {
    onboardingState.seen = true;
    onboardingState.seenVersion = "0.0.1";
    return render(Layout, {
      data: {
        uiLocale: "en",
        preferredRegion: "jp",
        siteVersion: "0.0.2",
        sidebarCollapsed: false,
        i18nMessages: {},
        globalNotices: []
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
    preferredRegion: "jp",
    siteVersion: "0.0.2",
    sidebarCollapsed: false,
    i18nMessages: {},
    globalNotices: []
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
    expect(groupRows[0]?.textContent?.trim()).toBe("navigation.moreSites");
    expect(sidebarPanel().querySelector("ul > li:last-child")).toBe(groupRows.at(-1));

    const links = groupRows.flatMap((row) => [...row.querySelectorAll("a")]);
    expect(links.map((link) => [link.textContent?.trim(), link.getAttribute("href")])).toEqual([
      ["navigation.storyReader", "https://media.example.test/story-reader"],
      ["navigation.live2d", "https://media.example.test/live2d"],
      ["navigation.chibi", "https://media.example.test/chibi"],
      ["eventTrackerLink", "https://tools.example.test/tracker/jp"],
      ["navigation.musicRecommender", "https://tools.example.test/music-recommender"]
    ]);
    for (const link of links) {
      expect(link.getAttribute("target")).toBe("_blank");
      expect(link.getAttribute("aria-label")).toBe(
        `${link.textContent?.trim()} (notification.opensInNewWindow)`
      );
    }
  });

  it("shows only the entries whose site is configured", async () => {
    publicEnv.PUBLIC_TOOLS_SITE_BASE_URL = "https://tools.example.test";
    await setup(1440);

    const links = [...sidebarPanel().querySelectorAll('[data-sidebar-group="moreSites"] a')];
    expect(links.map((link) => link.textContent?.trim())).toEqual([
      "eventTrackerLink",
      "navigation.musicRecommender"
    ]);
  });

  it("omits the whole group when no sister site is configured", async () => {
    await setup(1440);

    expect(screen.queryByText("navigation.moreSites")).toBeNull();
    expect(sidebarPanel().querySelector('[data-sidebar-group="moreSites"]')).toBeNull();
  });
});
