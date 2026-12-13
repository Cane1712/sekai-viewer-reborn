import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18N_PENDING_ATTRIBUTE, resolveVisitorUiLocale } from "#lib/i18n/client-locale.js";
import { repoLocaleByUiLocale } from "#lib/i18n/config.js";
import { createI18nHeadScriptTransform } from "#lib/i18n/head-script.js";
import { getRouteI18nNamespaces } from "#lib/i18n/route-namespaces.js";
import { getI18nBaseUrl } from "#lib/i18n/runtime.js";

// The server writes the inline script that picks the UI language before first paint into
// app.html. These tests run the rendered page's script and hold it to the module.
const appHtml = readFileSync(resolve(process.cwd(), "src/app.html"), "utf8");

const inlineI18nScript = (html: string): string => {
  const script = [
    ...new DOMParser().parseFromString(html, "text/html").querySelectorAll("script:not([src])")
  ]
    .map((element) => element.textContent ?? "")
    .find((text) => text.includes(I18N_PENDING_ATTRIBUTE));
  if (!script) throw new Error("No inline i18n script in src/app.html");
  return script;
};

const renderAppHtml = (pathname: string) =>
  createI18nHeadScriptTransform(pathname)({ html: appHtml });

const runScript = (pathname = "/card/jp/1") =>
  (new Function(inlineI18nScript(renderAppHtml(pathname))) as () => void)();

const root = document.documentElement;
const addedLinks = () =>
  [...document.head.querySelectorAll<HTMLLinkElement>("link")].map((link) => ({
    rel: link.rel,
    href: link.href,
    as: link.getAttribute("as"),
    crossOrigin: link.crossOrigin
  }));

const setCookie = (name: string, value: string) => {
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/`;
};

const stubLanguages = (languages: readonly string[]) =>
  vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);

beforeEach(() => {
  vi.useFakeTimers();
  stubLanguages([]);
});

afterEach(() => {
  document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
  document.cookie = "content_site_ui_locale=; Max-Age=0; Path=/";
  document.head.querySelectorAll("link").forEach((link) => link.remove());
  root.removeAttribute(I18N_PENDING_ATTRIBUTE);
  root.removeAttribute("lang");
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const savedValues = [
  "en",
  "ja",
  "JA_jp",
  "ko-KR",
  "zh",
  "zh-CN",
  "zh-SG",
  "zh-TW",
  "zh-HK",
  "zh-MO",
  "zh-Hans",
  "zh-Hans-HK",
  "zh-Hant",
  "zh-Hant-CN",
  "zh-yue",
  "zh-yue-Hans",
  "yue",
  "YUE_hk",
  "yue-Hans",
  "cmn-Hant",
  "cmn-TW",
  "zh-cmn-Hant-CN",
  "zh-419",
  "pt-BR",
  "ar",
  "not_a_locale",
  "*",
  "",
  " ja "
];

describe("the content-site inline language script", () => {
  it("starts with the site default with nothing saved and no browser language", () => {
    runScript();
    expect(root.lang).toBe("zh-CN");
    expect(resolveVisitorUiLocale()).toBe("zh-CN");
  });

  it.each(savedValues)("reads the shared cookie %j as the module does", (value) => {
    setCookie("sekai_ui_locale", value);
    runScript();
    expect(root.lang).toBe(resolveVisitorUiLocale());
  });

  it.each(savedValues)("reads the legacy cookie %j as the module does", (value) => {
    setCookie("content_site_ui_locale", value);
    runScript();
    expect(root.lang).toBe(resolveVisitorUiLocale());
  });

  it.each(savedValues)("reads the browser language %j as the module does", (value) => {
    stubLanguages(["sw", value, "fr"]);
    runScript();
    expect(root.lang).toBe(resolveVisitorUiLocale());
  });

  it("lets a recognized shared cookie win over the legacy cookie and the browser", () => {
    setCookie("sekai_ui_locale", "ko");
    setCookie("content_site_ui_locale", "ja-JP");
    stubLanguages(["zh-TW"]);
    runScript();
    expect(root.lang).toBe("ko-KR");
    expect(resolveVisitorUiLocale()).toBe("ko-KR");
  });

  it("leaves English visible and preloads nothing", () => {
    stubLanguages(["en-US"]);
    runScript();
    expect(root.lang).toBe("en");
    expect(root.hasAttribute(I18N_PENDING_ATTRIBUTE)).toBe(false);
    expect(addedLinks()).toEqual([]);
  });

  it("hides UI text for another language and reveals it after 2.5 s at the latest", () => {
    setCookie("sekai_ui_locale", "ja-JP");
    runScript();
    expect(root.hasAttribute(I18N_PENDING_ATTRIBUTE)).toBe(true);
    vi.advanceTimersByTime(2_499);
    expect(root.hasAttribute(I18N_PENDING_ATTRIBUTE)).toBe(true);
    vi.advanceTimersByTime(1);
    expect(root.hasAttribute(I18N_PENDING_ATTRIBUTE)).toBe(false);
  });

  it.each(["/card/jp/1", "/", "/stamps/jp"])(
    "preconnects and preloads the dictionary files the app fetches on %s",
    (pathname) => {
      setCookie("sekai_ui_locale", "ja-JP");
      runScript(pathname);
      const baseUrl = getI18nBaseUrl();
      const files = (locale: string) =>
        getRouteI18nNamespaces(pathname).map(
          (namespace) =>
            `${baseUrl}/${locale}/${namespace === "shared" ? "shared/shared" : namespace}.json`
        );

      expect(addedLinks()).toEqual([
        {
          rel: "preconnect",
          href: `${new URL(baseUrl).origin}/`,
          as: null,
          crossOrigin: "anonymous"
        },
        ...files(repoLocaleByUiLocale["ja-JP"]).map((href) => ({
          rel: "preload",
          href,
          as: "fetch",
          crossOrigin: "anonymous"
        }))
      ]);
    }
  );

  it("leaves the text visible without scripts: only the script sets the pending state", () => {
    const html = new DOMParser().parseFromString(renderAppHtml("/"), "text/html").documentElement;
    expect(html.hasAttribute(I18N_PENDING_ATTRIBUTE)).toBe(false);
    expect(() => inlineI18nScript(appHtml)).toThrow("No inline i18n script");
  });
});
