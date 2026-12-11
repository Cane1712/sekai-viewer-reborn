import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { I18nMessages } from "@platform/i18n-runtime";
import { DEFAULT_DATE_TIME_FORMAT_PREFERENCES } from "@platform/ui-shell/date-time-format";
import { getLocalI18nMessages, type I18nNamespace } from "#lib/i18n/runtime.js";
import { DEFAULT_REGION, SIDEBAR_COLLAPSED_COOKIE_NAME } from "#lib/i18n/region.js";

const UI_LOCALE_COOKIE_NAME = "sekai_ui_locale";
const PREFERRED_REGION_COOKIE_NAME = "sekai_preferred_region";
import packageJson from "../../package.json";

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

const { fetchGlobalNotices } = vi.hoisted(() => ({
  fetchGlobalNotices: vi.fn()
}));

vi.mock("#lib/server/notifications.js", () => ({
  fetchGlobalNotices
}));

import { load } from "../routes/+layout.server";

const createLoadEvent = (pathname: string, locale = "en", region?: string) =>
  ({
    cookies: {
      get: vi.fn((name: string) =>
        name === UI_LOCALE_COOKIE_NAME
          ? locale
          : name === PREFERRED_REGION_COOKIE_NAME
            ? region
            : undefined
      )
    },
    fetch: vi.fn(),
    url: new URL(`https://viewer.test${pathname}`)
  }) as unknown as Parameters<typeof load>[0];

describe("content-site layout server load", () => {
  beforeEach(() => {
    fetchGlobalNotices.mockResolvedValue([]);
  });

  it("returns the remote route bundle for the selected locale", async () => {
    const messages = { eventDetailTitle: "Event details" };
    loadI18nMessageBundle.mockResolvedValueOnce(messages);

    await expect(load(createLoadEvent("/event/jp/123", "en-US"))).resolves.toEqual({
      i18nMessages: messages,
      uiLocale: "en",
      preferredRegion: DEFAULT_REGION,
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
      globalNotices: [],
      siteVersion: packageJson.version
    });
    expect(loadI18nMessageBundle).toHaveBeenCalledWith(
      "en",
      ["shared", "common", "event", "error"],
      expect.any(Function)
    );
  });

  it("loads the browser language on a first visit without a locale cookie", async () => {
    loadI18nMessageBundle.mockResolvedValueOnce({});
    const event = {
      ...createLoadEvent("/", ""),
      request: new Request("https://viewer.test/", {
        headers: { "accept-language": "ko-KR,ko;q=0.9,en;q=0.8" }
      })
    } as unknown as Parameters<typeof load>[0];

    await expect(load(event)).resolves.toMatchObject({ uiLocale: "ko-KR" });
    expect(loadI18nMessageBundle).toHaveBeenCalledWith(
      "ko-KR",
      ["shared", "common", "home", "event", "error"],
      expect.any(Function)
    );
  });

  it("reads the saved collapsed sidebar rail from its cookie", async () => {
    loadI18nMessageBundle.mockResolvedValueOnce({});
    const event = {
      ...createLoadEvent("/"),
      cookies: {
        get: vi.fn((name: string) => (name === SIDEBAR_COLLAPSED_COOKIE_NAME ? "1" : undefined))
      }
    } as unknown as Parameters<typeof load>[0];

    await expect(load(event)).resolves.toMatchObject({ sidebarCollapsed: true });
    expect(SIDEBAR_COLLAPSED_COOKIE_NAME).toBe("content_site_sidebar_collapsed");
  });

  it("reads the shared date and time format cookies", async () => {
    loadI18nMessageBundle.mockResolvedValueOnce({});
    const cookies: Record<string, string> = { sekai_time_format: "24", sekai_date_format: "ymd" };
    const event = {
      ...createLoadEvent("/"),
      cookies: { get: vi.fn((name: string) => cookies[name]) }
    } as unknown as Parameters<typeof load>[0];

    await expect(load(event)).resolves.toMatchObject({
      dateTimeFormat: { timeFormat: "24", dateFormat: "ymd" }
    });
  });

  it("loads the mysekai namespace for MySekai routes", async () => {
    loadI18nMessageBundle.mockResolvedValueOnce({});

    await load(createLoadEvent("/mysekai/fixture/jp/7"));

    expect(loadI18nMessageBundle).toHaveBeenCalledWith(
      "en",
      ["shared", "common", "mysekai", "error"],
      expect.any(Function)
    );
  });

  it("loads the stamp namespace for the stamp list", async () => {
    loadI18nMessageBundle.mockResolvedValueOnce({});

    await load(createLoadEvent("/stamps/jp"));

    expect(loadI18nMessageBundle).toHaveBeenCalledWith(
      "en",
      ["shared", "common", "stamp", "error"],
      expect.any(Function)
    );
  });

  it("loads the comic namespace for the comic list", async () => {
    loadI18nMessageBundle.mockResolvedValueOnce({});

    await load(createLoadEvent("/comics/jp"));

    expect(loadI18nMessageBundle).toHaveBeenCalledWith(
      "en",
      ["shared", "common", "comic", "error"],
      expect.any(Function)
    );
  });

  it("loads the costume namespace for the costume list and detail", async () => {
    loadI18nMessageBundle.mockResolvedValue({});

    await load(createLoadEvent("/costumes/jp"));
    await load(createLoadEvent("/costume/jp/11"));

    expect(loadI18nMessageBundle).toHaveBeenCalledTimes(2);
    for (const call of loadI18nMessageBundle.mock.calls) {
      expect(call[1]).toEqual(["shared", "common", "costume", "error"]);
    }
  });

  it("loads the unit namespace for unit detail routes", async () => {
    loadI18nMessageBundle.mockResolvedValueOnce({ unitRosterTitle: "Members" });

    await expect(load(createLoadEvent("/unit/jp/idol"))).resolves.toEqual({
      i18nMessages: { unitRosterTitle: "Members" },
      uiLocale: "en",
      preferredRegion: DEFAULT_REGION,
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
      globalNotices: [],
      siteVersion: packageJson.version
    });
    expect(loadI18nMessageBundle).toHaveBeenCalledWith(
      "en",
      ["shared", "common", "unit", "error"],
      expect.any(Function)
    );
  });

  it("loads the home namespace for news routes", async () => {
    loadI18nMessageBundle.mockResolvedValueOnce({ gameNewsTitle: "Game News" });

    await expect(load(createLoadEvent("/news/jp"))).resolves.toEqual({
      i18nMessages: { gameNewsTitle: "Game News" },
      uiLocale: "en",
      preferredRegion: DEFAULT_REGION,
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
      globalNotices: [],
      siteVersion: packageJson.version
    });
    expect(loadI18nMessageBundle).toHaveBeenCalledWith(
      "en",
      ["shared", "common", "home", "error"],
      expect.any(Function)
    );
  });

  it("loads the home namespace for support routes", async () => {
    const messages = { supportTitle: "Support" };
    loadI18nMessageBundle.mockResolvedValueOnce(messages);

    await expect(load(createLoadEvent("/support"))).resolves.toEqual({
      i18nMessages: messages,
      uiLocale: "en",
      preferredRegion: DEFAULT_REGION,
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
      globalNotices: [],
      siteVersion: packageJson.version
    });
    expect(loadI18nMessageBundle).toHaveBeenCalledWith(
      "en",
      ["shared", "common", "home", "error"],
      expect.any(Function)
    );
  });

  it("returns the normalized preferred region from its cookie", async () => {
    loadI18nMessageBundle.mockResolvedValueOnce({});

    await expect(load(createLoadEvent("/", "en", "kr"))).resolves.toMatchObject({
      preferredRegion: "kr"
    });
  });

  it("returns local route messages when remote bundle loading fails", async () => {
    loadI18nMessageBundle.mockRejectedValueOnce(new Error("dictionary unavailable"));

    await expect(load(createLoadEvent("/cards/jp"))).resolves.toEqual({
      i18nMessages: getLocalI18nMessages(["shared", "common", "card", "event", "error"]),
      uiLocale: "en",
      preferredRegion: DEFAULT_REGION,
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
      globalNotices: [],
      siteVersion: packageJson.version
    });
  });

  it("returns local route messages when remote bundle loading exceeds the deadline", async () => {
    vi.useFakeTimers();
    loadI18nMessageBundle.mockReturnValueOnce(new Promise(() => {}));

    const result = load(createLoadEvent("/musics/jp"));
    await vi.advanceTimersByTimeAsync(2_500);

    await expect(result).resolves.toEqual({
      i18nMessages: getLocalI18nMessages(["shared", "common", "music", "error"]),
      uiLocale: "en",
      preferredRegion: DEFAULT_REGION,
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
      globalNotices: [],
      siteVersion: packageJson.version
    });
  });

  it("includes global notices fetched from the notifications feed", async () => {
    const notices = [
      { id: "maintenance", version: 1, severity: "info" as const, title: "Watch", message: "Here" }
    ];
    fetchGlobalNotices.mockResolvedValueOnce(notices);
    loadI18nMessageBundle.mockResolvedValueOnce({});

    const event = createLoadEvent("/cards/jp");
    await expect(load(event)).resolves.toEqual({
      i18nMessages: {},
      uiLocale: "en",
      preferredRegion: DEFAULT_REGION,
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
      globalNotices: notices,
      siteVersion: packageJson.version
    });
    expect(fetchGlobalNotices).toHaveBeenCalledWith(event.fetch);
  });

  it("keeps rendering with empty notices when the notifications feed is unavailable", async () => {
    // fetchGlobalNotices never rejects: an unavailable feed resolves to [].
    fetchGlobalNotices.mockResolvedValueOnce([]);
    loadI18nMessageBundle.mockResolvedValueOnce({});

    await expect(load(createLoadEvent("/"))).resolves.toEqual({
      i18nMessages: {},
      uiLocale: "en",
      preferredRegion: DEFAULT_REGION,
      sidebarCollapsed: false,
      dateTimeFormat: DEFAULT_DATE_TIME_FORMAT_PREFERENCES,
      globalNotices: [],
      siteVersion: packageJson.version
    });
  });
});

afterEach(() => {
  vi.useRealTimers();
  vi.clearAllMocks();
});
