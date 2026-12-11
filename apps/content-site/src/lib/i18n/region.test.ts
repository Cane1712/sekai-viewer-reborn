import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_REGION,
  DEFAULT_UI_LOCALE,
  getRequestUiLocale,
  LEGACY_PREFERRED_REGION_COOKIE_NAME,
  LEGACY_UI_LOCALE_COOKIE_NAME,
  migrateUiLocaleCookie,
  PREFERRED_REGION_CHANGE_EVENT,
  PREFERRED_REGION_STORAGE_KEY,
  normalizeRegion,
  normalizeUiLocale,
  persistPreferredRegion,
  persistUiLocale,
  readRequestPreferredRegion,
  resolvePreferredRegion
} from "./region";

const PREFERRED_REGION_COOKIE_NAME = "sekai_preferred_region";
const UI_LOCALE_COOKIE_NAME = "sekai_ui_locale";

describe("region and locale preferences", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
    for (const name of [
      PREFERRED_REGION_COOKIE_NAME,
      LEGACY_PREFERRED_REGION_COOKIE_NAME,
      UI_LOCALE_COOKIE_NAME,
      LEGACY_UI_LOCALE_COOKIE_NAME
    ]) {
      document.cookie = `${name}=; Max-Age=0; Path=/`;
    }
  });

  it.each([
    ["jp", "jp"],
    ["en", "en"],
    ["tw", "tw"],
    ["kr", "kr"],
    ["cn", "cn"]
  ] as const)("accepts supported region %s", (value, expected) => {
    expect(normalizeRegion(value)).toBe(expected);
  });

  it("falls back for missing, unsupported, and custom region values", () => {
    expect(normalizeRegion(undefined)).toBe(DEFAULT_REGION);
    expect(normalizeRegion(null, "en")).toBe("en");
    expect(normalizeRegion("global", "tw")).toBe("tw");
  });

  it.each([
    ["en-US", "en"],
    ["en-GB", "en"],
    ["zh", "zh-CN"],
    ["JA", "ja-JP"],
    ["ko_kr", "ko-KR"],
    ["ZH_tw", "zh-TW"],
    ["YUE", "zh-TW"],
    ["yue_HK", "zh-TW"],
    ["ja-JP", "ja-JP"],
    ["ko-KR", "ko-KR"],
    ["zh-CN", "zh-CN"],
    ["zh-TW", "zh-TW"]
  ] as const)("normalizes locale variant %s", (value, expected) => {
    expect(normalizeUiLocale(value)).toBe(expected);
  });

  it("uses the locale fallback for missing and unsupported values", () => {
    expect(normalizeUiLocale(undefined)).toBe(DEFAULT_UI_LOCALE);
    expect(normalizeUiLocale("pt-BR")).toBe(DEFAULT_UI_LOCALE);
    expect(normalizeUiLocale("ar")).toBe(DEFAULT_UI_LOCALE);
    expect(normalizeUiLocale(null, "en")).toBe("en");
    expect(normalizeUiLocale("unsupported", "ja-JP")).toBe("ja-JP");
  });

  it("returns the default region during SSR without reading storage", () => {
    vi.stubGlobal("window", undefined);
    const getItem = vi.spyOn(Storage.prototype, "getItem");

    expect(resolvePreferredRegion()).toBe(DEFAULT_REGION);
    expect(getItem).not.toHaveBeenCalled();
  });

  it("reads a normalized preferred region from localStorage in the browser", () => {
    localStorage.setItem(PREFERRED_REGION_STORAGE_KEY, "en");

    expect(resolvePreferredRegion()).toBe("en");
    expect(document.cookie).toContain(`${PREFERRED_REGION_COOKIE_NAME}=en`);
  });

  it("prefers the cookie and synchronizes localStorage", () => {
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=kr; Path=/`;
    localStorage.setItem(PREFERRED_REGION_STORAGE_KEY, "en");

    expect(resolvePreferredRegion()).toBe("kr");
    expect(localStorage.getItem(PREFERRED_REGION_STORAGE_KEY)).toBe("kr");
  });

  it("keeps matching cookie and localStorage region preferences in sync", () => {
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=en; Path=/`;
    localStorage.setItem(PREFERRED_REGION_STORAGE_KEY, "en");

    expect(resolvePreferredRegion()).toBe("en");
    expect(localStorage.getItem(PREFERRED_REGION_STORAGE_KEY)).toBe("en");
  });

  it("prefers the shared region cookie over the legacy cookie", () => {
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=tw; Path=/`;
    document.cookie = `${LEGACY_PREFERRED_REGION_COOKIE_NAME}=kr; Path=/`;

    expect(resolvePreferredRegion()).toBe("tw");
  });

  it("copies the legacy region cookie to the shared cookie and keeps the legacy one", () => {
    document.cookie = `${LEGACY_PREFERRED_REGION_COOKIE_NAME}=kr; Path=/`;

    expect(resolvePreferredRegion()).toBe("kr");
    expect(document.cookie).toContain(`${PREFERRED_REGION_COOKIE_NAME}=kr`);
    expect(document.cookie).toContain(`${LEGACY_PREFERRED_REGION_COOKIE_NAME}=kr`);
    expect(localStorage.getItem(PREFERRED_REGION_STORAGE_KEY)).toBe("kr");
  });

  it("reads the request region from the shared cookie, then the legacy cookie", () => {
    const read = (cookies: Record<string, string>) =>
      readRequestPreferredRegion({ get: (name) => cookies[name] });

    expect(read({ sekai_preferred_region: "tw", content_site_preferred_region: "kr" })).toBe("tw");
    expect(read({ sekai_preferred_region: "global", content_site_preferred_region: "kr" })).toBe(
      "kr"
    );
    expect(read({})).toBeNull();
  });

  it("reads the request locale from the shared cookie, then the legacy cookie", () => {
    const read = (cookies: Record<string, string>) =>
      getRequestUiLocale({ cookies: { get: (name) => cookies[name] } }).locale;

    expect(read({ sekai_ui_locale: "ko", content_site_ui_locale: "en" })).toBe("ko-KR");
    expect(read({ content_site_ui_locale: "en" })).toBe("en");
    expect(read({})).toBe(DEFAULT_UI_LOCALE);
  });

  it("saves the locale in the shared cookie and migrates the legacy locale once", () => {
    document.cookie = `${LEGACY_UI_LOCALE_COOKIE_NAME}=ja-JP; Path=/`;
    migrateUiLocaleCookie();
    expect(document.cookie).toContain(`${UI_LOCALE_COOKIE_NAME}=ja-JP`);

    persistUiLocale("ko-KR");
    migrateUiLocaleCookie();
    expect(document.cookie).toContain(`${UI_LOCALE_COOKIE_NAME}=ko-KR`);
    expect(document.cookie).toContain(`${LEGACY_UI_LOCALE_COOKIE_NAME}=ja-JP`);
  });

  it("ignores unsupported and malformed preferred-region cookies", () => {
    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=global; Path=/`;
    expect(resolvePreferredRegion()).toBe(DEFAULT_REGION);

    document.cookie = `${PREFERRED_REGION_COOKIE_NAME}=%; Path=/`;
    expect(resolvePreferredRegion()).toBe(DEFAULT_REGION);
  });

  it("handles missing document globals without persisting a region", () => {
    vi.stubGlobal("document", undefined);

    expect(resolvePreferredRegion()).toBe(DEFAULT_REGION);
    expect(() => persistPreferredRegion("en")).not.toThrow();
  });

  it("migrates the legacy home region preference", () => {
    localStorage.setItem("home-region", "tw");

    expect(resolvePreferredRegion()).toBe("tw");
    expect(localStorage.getItem(PREFERRED_REGION_STORAGE_KEY)).toBe("tw");
    expect(localStorage.getItem("home-region")).toBeNull();
    expect(document.cookie).toContain(`${PREFERRED_REGION_COOKIE_NAME}=tw`);
  });

  it("persists the region and announces browser changes", () => {
    const listener = vi.fn();
    window.addEventListener(PREFERRED_REGION_CHANGE_EVENT, listener);

    persistPreferredRegion("kr");

    expect(localStorage.getItem(PREFERRED_REGION_STORAGE_KEY)).toBe("kr");
    expect(document.cookie).toContain(`${PREFERRED_REGION_COOKIE_NAME}=kr`);
    expect(document.cookie).not.toContain(LEGACY_PREFERRED_REGION_COOKIE_NAME);
    expect(listener).toHaveBeenCalledOnce();
    expect(listener.mock.calls[0]?.[0]).toMatchObject({
      type: PREFERRED_REGION_CHANGE_EVENT,
      detail: "kr"
    });
  });
});
