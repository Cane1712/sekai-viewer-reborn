import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { I18nMessages } from "@platform/i18n-runtime";
import { getLocalI18nMessages, type I18nNamespace } from "#lib/i18n/runtime.js";

const environment = vi.hoisted(() => ({ browser: true }));
vi.mock("$app/env", () => ({
  get browser() {
    return environment.browser;
  },
  dev: false,
  version: "test-build"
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
  preferredRegion: "jp" as const,
  sidebarCollapsed: false,
  dateTimeFormat: { timeFormat: "auto", dateFormat: "auto" },
  globalNotices: [],
  siteVersion: "1.0.0"
};

// Each test starts before activation, like a fresh page load.
const importModules = async () => {
  vi.resetModules();
  const [{ load }, clientLocale] = await Promise.all([
    import("../routes/+layout"),
    import("#lib/i18n/client-locale.js")
  ]);
  return { load, ...clientLocale };
};

const createLoadEvent = (pathname: string) => {
  const event = {
    data: serverData,
    depends: vi.fn(),
    fetch: vi.fn(),
    url: new URL(`https://viewer.test${pathname}`)
  };
  return event as typeof event & Parameters<Awaited<ReturnType<typeof importModules>>["load"]>[0];
};

beforeEach(() => {
  environment.browser = true;
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});

describe("content-site root load", () => {
  it("renders the bundled English on the server and keeps the server data", async () => {
    environment.browser = false;
    const { load, activateUiLocale, UI_LOCALE_DEPENDENCY } = await importModules();
    // Server module state is never read, even when a browser module would have a locale.
    activateUiLocale("ja-JP");
    const event = createLoadEvent("/card/jp/1");

    await expect(load(event)).resolves.toEqual({
      ...serverData,
      uiLocale: "en",
      i18nMessages: getLocalI18nMessages(["shared", "common", "card", "event", "error", "server"])
    });
    expect(event.depends).toHaveBeenCalledWith(UI_LOCALE_DEPENDENCY);
    expect(loadI18nMessageBundle).not.toHaveBeenCalled();
  });

  it("renders the bundled English in the browser until a locale is activated", async () => {
    const { load } = await importModules();

    await expect(load(createLoadEvent("/musics/jp"))).resolves.toMatchObject({
      uiLocale: "en",
      i18nMessages: getLocalI18nMessages(["shared", "common", "music", "error"])
    });
    expect(loadI18nMessageBundle).not.toHaveBeenCalled();
  });

  it("loads the activated locale's dictionary for the route's namespaces", async () => {
    const { load, activateUiLocale } = await importModules();
    const messages = { "shared.shell.home": "ホーム" };
    loadI18nMessageBundle.mockResolvedValueOnce(messages);
    activateUiLocale("ja-JP");
    const event = createLoadEvent("/event/jp/12");

    await expect(load(event)).resolves.toMatchObject({
      ...serverData,
      uiLocale: "ja-JP",
      i18nMessages: messages
    });
    expect(loadI18nMessageBundle).toHaveBeenCalledWith(
      "ja-JP",
      ["shared", "common", "event", "error", "server"],
      event.fetch
    );
  });

  it("fetches nothing for an activated English", async () => {
    const { load, activateUiLocale } = await importModules();
    activateUiLocale("en");

    await expect(load(createLoadEvent("/stamps/jp"))).resolves.toMatchObject({
      uiLocale: "en",
      i18nMessages: getLocalI18nMessages(["shared", "common", "stamp", "error"])
    });
    expect(loadI18nMessageBundle).not.toHaveBeenCalled();
  });

  it("falls back to the bundled English when the dictionary fails", async () => {
    const { load, activateUiLocale } = await importModules();
    loadI18nMessageBundle.mockRejectedValueOnce(new Error("dictionary unavailable"));
    activateUiLocale("ko-KR");

    await expect(load(createLoadEvent("/cards/jp"))).resolves.toMatchObject({
      uiLocale: "ko-KR",
      i18nMessages: getLocalI18nMessages(["shared", "common", "card", "event", "error"])
    });
  });

  it("falls back to the bundled English when the dictionary misses the 2.5 s budget", async () => {
    const { load, activateUiLocale } = await importModules();
    vi.useFakeTimers();
    loadI18nMessageBundle.mockReturnValueOnce(new Promise(() => {}));
    activateUiLocale("zh-TW");

    const result = load(createLoadEvent("/"));
    await vi.advanceTimersByTimeAsync(2_500);

    await expect(result).resolves.toMatchObject({
      uiLocale: "zh-TW",
      i18nMessages: getLocalI18nMessages(["shared", "common", "home", "event", "error", "server"])
    });
  });
});
