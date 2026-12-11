import { describe, expect, it, vi } from "vitest";
import packageJson from "../../package.json";

vi.mock("#lib/server/notifications.js", () => ({
  fetchGlobalNotices: vi.fn().mockResolvedValue([])
}));

vi.mock("#lib/story/story-resolver.server.js", () => ({
  getStoryAssetBase: () => "https://storage.example.test"
}));

import { getLocalI18nMessages, mediaLabI18nNamespaces } from "#lib/i18n/runtime.js";
import {
  DEFAULT_UI_LOCALE,
  SIDEBAR_COLLAPSED_COOKIE_NAME,
  LEGACY_UI_LOCALE_COOKIE_NAME,
  supportedUiLocales
} from "#lib/i18n/region.js";
import { load } from "../routes/+layout.server";

describe("media-lab-site layout server load", () => {
  it("passes localized messages, locale, notices, the package version, and the asset base to the site layout", async () => {
    const loadEvent = {
      cookies: { get: vi.fn().mockReturnValue(undefined) },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toEqual({
      globalNotices: [],
      i18nMessages: getLocalI18nMessages(mediaLabI18nNamespaces),
      uiLocale: DEFAULT_UI_LOCALE,
      preferredRegion: "jp",
      sidebarCollapsed: false,
      dateTimeFormat: { timeFormat: "auto", dateFormat: "auto" },
      siteVersion: packageJson.version,
      assetBase: "https://storage.example.test"
    });
    expect(loadEvent.cookies.get).toHaveBeenCalledWith("sekai_ui_locale");
    expect(loadEvent.cookies.get).toHaveBeenCalledWith(LEGACY_UI_LOCALE_COOKIE_NAME);
  });

  it("reads the shared locale and region cookies before the legacy locale cookie", async () => {
    const cookies: Record<string, string> = {
      sekai_ui_locale: "ko",
      sekai_preferred_region: "tw",
      media_lab_site_ui_locale: "ja-JP"
    };
    const loadEvent = {
      cookies: { get: (name: string) => cookies[name] },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toMatchObject({
      uiLocale: "ko-KR",
      preferredRegion: "tw"
    });
  });

  it("reads the shared date and time format cookies", async () => {
    const cookies: Record<string, string> = { sekai_time_format: "12", sekai_date_format: "dmy" };
    const loadEvent = {
      cookies: { get: (name: string) => cookies[name] },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toMatchObject({
      dateTimeFormat: { timeFormat: "12", dateFormat: "dmy" }
    });
  });

  it("reads the saved collapsed sidebar rail from its cookie", async () => {
    const loadEvent = {
      cookies: {
        get: vi.fn((name: string) => (name === SIDEBAR_COLLAPSED_COOKIE_NAME ? "1" : undefined))
      },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toMatchObject({ sidebarCollapsed: true });
    expect(SIDEBAR_COLLAPSED_COOKIE_NAME).toBe("media_lab_site_sidebar_collapsed");
  });

  it("normalizes the persisted UI locale cookie", async () => {
    const loadEvent = {
      cookies: { get: vi.fn().mockReturnValue("zh") },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toMatchObject({ uiLocale: "zh-CN" });
  });

  it("passes every supported locale cookie through to the layout unchanged", async () => {
    for (const locale of supportedUiLocales) {
      const loadEvent = {
        cookies: { get: vi.fn().mockReturnValue(locale) },
        fetch: vi.fn()
      } as unknown as Parameters<typeof load>[0];

      await expect(load(loadEvent)).resolves.toMatchObject({ uiLocale: locale });
    }
  });

  it("treats a dropped locale cookie such as ar as no saved preference", async () => {
    const loadEvent = {
      cookies: { get: vi.fn().mockReturnValue("ar") },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toMatchObject({ uiLocale: "en" });
  });

  it("reads a saved Cantonese locale cookie as Traditional Chinese", async () => {
    const loadEvent = {
      cookies: { get: vi.fn().mockReturnValue("yue") },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toMatchObject({ uiLocale: "zh-TW" });
  });

  it("falls back to the default locale for unknown locale cookies", async () => {
    const loadEvent = {
      cookies: { get: vi.fn().mockReturnValue("xx") },
      fetch: vi.fn()
    } as unknown as Parameters<typeof load>[0];

    await expect(load(loadEvent)).resolves.toMatchObject({ uiLocale: DEFAULT_UI_LOCALE });
  });
});
