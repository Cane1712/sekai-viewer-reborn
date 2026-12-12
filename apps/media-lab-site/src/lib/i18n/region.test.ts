// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_UI_LOCALE,
  LEGACY_UI_LOCALE_COOKIE_NAME,
  migrateUiLocaleCookie,
  normalizeUiLocale,
  persistUiLocale,
  supportedUiLocales
} from "./region";

afterEach(() => vi.restoreAllMocks());

describe("media-lab-site ui locale region module", () => {
  it("keeps the legacy cookie name it still reads", () => {
    expect(LEGACY_UI_LOCALE_COOKIE_NAME).toBe("media_lab_site_ui_locale");
  });

  it("offers every shared UI locale with English as the default", () => {
    expect(supportedUiLocales).toEqual(["en", "ja-JP", "ko-KR", "zh-CN", "zh-TW"]);
    expect(DEFAULT_UI_LOCALE).toBe("en");
  });

  it("normalizes locale values through the shared helper", () => {
    expect(normalizeUiLocale("ja-JP")).toBe("ja-JP");
    expect(normalizeUiLocale("zh")).toBe("zh-CN");
    expect(normalizeUiLocale("en-US")).toBe("en");
    expect(normalizeUiLocale("yue-HK")).toBe("zh-TW");
    expect(normalizeUiLocale("fr-FR")).toBe(DEFAULT_UI_LOCALE);
    expect(normalizeUiLocale("ar")).toBe(DEFAULT_UI_LOCALE);
    expect(normalizeUiLocale("JA_jp")).toBe("ja-JP");
    expect(normalizeUiLocale("xx")).toBe(DEFAULT_UI_LOCALE);
    expect(normalizeUiLocale(undefined)).toBe(DEFAULT_UI_LOCALE);
  });

  it("saves every supported locale in the shared cookie", () => {
    const cookieSetter = vi.spyOn(document, "cookie", "set").mockImplementation(() => {});
    for (const locale of supportedUiLocales) persistUiLocale(locale);
    expect(cookieSetter.mock.calls.map(([cookie]) => cookie)).toEqual(
      supportedUiLocales.map(
        (locale) => `sekai_ui_locale=${locale}; Path=/; Max-Age=31536000; SameSite=Lax`
      )
    );
  });

  it("copies only a recognized legacy locale and keeps an existing shared locale", () => {
    const cookieSetter = vi.spyOn(document, "cookie", "set").mockImplementation(() => {});
    const cookieGetter = vi.spyOn(document, "cookie", "get");

    cookieGetter.mockReturnValue("media_lab_site_ui_locale=ja_JP");
    migrateUiLocaleCookie();
    cookieGetter.mockReturnValue("media_lab_site_ui_locale=xx");
    migrateUiLocaleCookie();
    cookieGetter.mockReturnValue("sekai_ui_locale=ko-KR; media_lab_site_ui_locale=zh-TW");
    migrateUiLocaleCookie();

    // The legacy value is copied once; an existing shared value is only renewed, never replaced.
    expect(cookieSetter.mock.calls).toEqual([
      ["sekai_ui_locale=ja-JP; Path=/; Max-Age=31536000; SameSite=Lax"],
      ["sekai_ui_locale=ko-KR; Path=/; Max-Age=31536000; SameSite=Lax"]
    ]);
  });
});
