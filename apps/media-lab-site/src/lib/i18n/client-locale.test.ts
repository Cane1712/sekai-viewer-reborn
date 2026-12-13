// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveVisitorUiLocale, UI_LOCALE_COOKIE_NAMES } from "./client-locale";

afterEach(() => {
  document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
  document.cookie = "media_lab_site_ui_locale=; Max-Age=0; Path=/";
  vi.restoreAllMocks();
});

describe("resolveVisitorUiLocale", () => {
  it("reads the shared cookie, then the legacy cookie, then the browser, then English", () => {
    expect(UI_LOCALE_COOKIE_NAMES).toEqual(["sekai_ui_locale", "media_lab_site_ui_locale"]);
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["fr", "ja"]);
    expect(resolveVisitorUiLocale()).toBe("ja-JP");
    document.cookie = "media_lab_site_ui_locale=zh-HK; Path=/";
    expect(resolveVisitorUiLocale()).toBe("zh-TW");
    document.cookie = "sekai_ui_locale=ko; Path=/";
    expect(resolveVisitorUiLocale()).toBe("ko-KR");
    document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
    document.cookie = "media_lab_site_ui_locale=; Max-Age=0; Path=/";
    vi.spyOn(navigator, "languages", "get").mockReturnValue(["fr"]);
    expect(resolveVisitorUiLocale()).toBe("en");
  });
});
