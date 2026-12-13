import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { I18nMessages } from "@platform/i18n-runtime";
import { getLocalI18nMessages, type I18nNamespace } from "#lib/i18n/runtime.js";

const environment = vi.hoisted(() => ({ browser: true }));
vi.mock("$app/env", () => ({
  get browser() {
    return environment.browser;
  },
  dev: false
}));

const { loadI18nMessageBundle } = vi.hoisted(() => ({
  loadI18nMessageBundle:
    vi.fn<
      (
        locale: string,
        namespaces: readonly I18nNamespace[],
        fetcher?: typeof fetch
      ) => Promise<I18nMessages>
    >()
}));
vi.mock("#lib/i18n/runtime.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("#lib/i18n/runtime.js")>()),
  loadI18nMessageBundle
}));

const serverData = {
  preferredRegion: "jp",
  assetBase: "/assets",
  sidebarCollapsed: false,
  dateTimeFormat: { timeFormat: "auto", dateFormat: "auto" },
  globalNotices: [],
  siteVersion: "1.0.0"
} as const;
const namespaces = ["shared", "common", "home", "live2d", "chibi", "story-reader"] as const;
const english = getLocalI18nMessages(namespaces);

// Each test starts before activation, like a fresh page load.
const importModules = async () => {
  vi.resetModules();
  const [{ load }, runtime] = await Promise.all([
    import("../routes/+layout"),
    import("@platform/i18n-runtime")
  ]);
  return { load, activateUiLocale: runtime.activateUiLocale };
};

const createLoadEvent = () => {
  const event = { data: serverData, depends: vi.fn(), fetch: vi.fn() };
  return event as typeof event & Parameters<Awaited<ReturnType<typeof importModules>>["load"]>[0];
};

beforeEach(() => {
  environment.browser = true;
});

afterEach(() => {
  vi.clearAllMocks();
});

describe("media-lab-site root load", () => {
  it("renders the bundled English on the server and keeps the server data", async () => {
    environment.browser = false;
    const { load, activateUiLocale } = await importModules();
    activateUiLocale("ja-JP");
    const event = createLoadEvent();

    await expect(load(event)).resolves.toEqual({
      ...serverData,
      uiLocale: "en",
      i18nMessages: english
    });
    expect(event.depends).toHaveBeenCalledWith("media-lab-site:ui-locale");
    expect(loadI18nMessageBundle).not.toHaveBeenCalled();
  });

  it("loads the activated locale's dictionary in the browser", async () => {
    const { load, activateUiLocale } = await importModules();
    const messages = { "shared.shell.home": "ホーム" };
    loadI18nMessageBundle.mockResolvedValueOnce(messages);
    activateUiLocale("ja-JP");
    const event = createLoadEvent();

    await expect(load(event)).resolves.toEqual({
      ...serverData,
      uiLocale: "ja-JP",
      i18nMessages: messages
    });
    expect(loadI18nMessageBundle).toHaveBeenCalledWith("ja-JP", namespaces, event.fetch);
  });
});
