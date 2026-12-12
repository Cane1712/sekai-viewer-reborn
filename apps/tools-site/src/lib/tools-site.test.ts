import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("$app/env/private", () => ({
  SEKAI_API_BASE_URL: " https://api.example.test/api/// ",
  SEKAI_MASTER_API_BASE_URL: " https://master.example.test/api/v1/// "
}));

vi.mock("$app/env/public", () => ({
  PUBLIC_SEKAI_I18N_BASE_URL: " https://i18n.example.test/// ",
  PUBLIC_SHARED_COOKIE_DOMAIN: ""
}));

vi.mock("$app/env", () => ({ browser: false, dev: false }));

import { repoLocaleByUiLocale, supportedUiLocales } from "#lib/i18n/config.js";
import { DEFAULT_UI_LOCALE, getRequestUiLocale, normalizeUiLocale } from "#lib/i18n/region.js";
import { normalizeRegion, supportedRegions, trackerSupportedRegions } from "#lib/regions.js";
import { getMasterApiBaseUrl, getSekaiApiBaseUrl } from "#lib/server/config.js";

describe("tools-site region and locale helpers", () => {
  it("normalizes supported regions and falls back for invalid values", () => {
    expect(supportedRegions).toEqual(["jp", "en", "tw", "kr", "cn"]);
    expect(trackerSupportedRegions).toEqual(["jp", "tw", "en", "kr"]);
    expect(normalizeRegion(" EN ", "jp")).toBe("en");
    expect(normalizeRegion("unknown", "jp")).toBe("jp");
    expect(normalizeRegion(null, "en")).toBe("en");
  });

  it("normalizes browser locale aliases and preserves supported locales", () => {
    expect(DEFAULT_UI_LOCALE).toBe("en");
    expect(supportedUiLocales).toEqual(["en", "ja-JP", "ko-KR", "zh-CN", "zh-TW"]);
    expect(normalizeUiLocale("en-US")).toBe("en");
    expect(normalizeUiLocale("en-GB")).toBe("en");
    expect(normalizeUiLocale("zh")).toBe("zh-CN");
    expect(normalizeUiLocale("ja-JP")).toBe("ja-JP");
    expect(normalizeUiLocale("unsupported", "ko-KR")).toBe("ko-KR");
    expect(normalizeUiLocale("YUE")).toBe("zh-TW");
    expect(normalizeUiLocale("fr-FR")).toBe("en");
    expect(normalizeUiLocale("ar")).toBe("en");
    expect(normalizeUiLocale("pt_br")).toBe("en");
    expect(normalizeUiLocale(undefined)).toBe("en");
  });

  it("maps UI locales to repository locales", () => {
    expect(Object.keys(repoLocaleByUiLocale)).toEqual(supportedUiLocales);
    expect(repoLocaleByUiLocale).toEqual({
      en: "en",
      "ja-JP": "ja",
      "ko-KR": "ko",
      "zh-CN": "zh-CN",
      "zh-TW": "zh-TW"
    });
  });

  it("reads the shared locale cookie before the legacy tools-site cookie", () => {
    const read = (cookies: Record<string, string>) =>
      getRequestUiLocale({ cookies: { get: (name: string) => cookies[name] } }).locale;

    expect(read({ sekai_ui_locale: "ko-KR", tools_site_ui_locale: "ja-JP" })).toBe("ko-KR");
    expect(read({ tools_site_ui_locale: "ja-JP" })).toBe("ja-JP");
    // A saved locale that is no longer offered does not count; Cantonese reads as zh-TW.
    expect(read({ sekai_ui_locale: "de", tools_site_ui_locale: "ja-JP" })).toBe("ja-JP");
    expect(read({ sekai_ui_locale: "yue" })).toBe("zh-TW");
    expect(read({})).toBe(DEFAULT_UI_LOCALE);
  });
});

// The runtime caches dictionaries per module instance, so every test loads a fresh copy.
const importRuntime = async () => {
  vi.resetModules();
  return import("#lib/i18n/runtime.js");
};

const notFoundFetcher = () => vi.fn(async () => new Response("Not found", { status: 404 }));

describe("tools-site i18n runtime", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("loads local namespace messages and translates them", async () => {
    const {
      createI18nTranslator,
      getLocalI18nMessages,
      loadI18nMessageBundle,
      toolsSiteI18nNamespaces
    } = await importRuntime();
    expect(toolsSiteI18nNamespaces).toEqual([
      "shared",
      "common",
      "server",
      "tracker",
      "music-recommender"
    ]);
    const messages = getLocalI18nMessages(["common", "tracker"]);

    expect(messages).toMatchObject({
      "shared.shell.home": "Home",
      "shared.shell.eventTracker": expect.any(String),
      "home.title": expect.any(String),
      "region.jp": expect.any(String),
      "region.en": expect.any(String),
      "region.tw": expect.any(String),
      "region.kr": expect.any(String),
      "region.cn": expect.any(String)
    });
    const translator = createI18nTranslator("en", messages);
    expect(translator("home.title")).toBe(messages["home.title"]);
    await expect(
      loadI18nMessageBundle("en", ["shared", "common"], notFoundFetcher())
    ).resolves.toMatchObject({ "shared.shell.home": "Home" });
  });

  it("requests the tools-site dictionary path and layers it over the English fallback", async () => {
    const { getLocalI18nMessages, loadI18nMessageBundle } = await importRuntime();
    const fetcher = vi.fn(async (input: string) => {
      if (input.includes("/ja/tools-site/common.json")) {
        return Response.json({ "home.title": "ツール" });
      }
      return new Response("Not found", { status: 404 });
    });

    const messages = await loadI18nMessageBundle("ja-JP", ["common"], fetcher);

    expect(fetcher).toHaveBeenCalledWith(
      "https://i18n.example.test/ja/tools-site/common.json",
      expect.anything()
    );
    expect(fetcher).toHaveBeenCalledWith(
      "https://i18n.example.test/en/tools-site/common.json",
      expect.anything()
    );
    expect(fetcher.mock.calls.some(([url]) => url.endsWith("/ja/common.json"))).toBe(false);
    expect(messages["home.title"]).toBe("ツール");
    expect(messages["shell.title"]).toBe(getLocalI18nMessages(["common"])["shell.title"]);
  });

  it("requests the shared catalogue without the site prefix, locale over remote and bundled English", async () => {
    const { getLocalI18nMessages, loadI18nMessageBundle } = await importRuntime();
    const fetcher = vi.fn(async (input: string) => {
      if (input.endsWith("/ja/shared/shared.json")) {
        return Response.json({ "shared.shell.home": "ホーム" });
      }
      if (input.endsWith("/en/shared/shared.json")) {
        return Response.json({ "shared.shell.home": "Start", "shared.action.close": "Done" });
      }
      return new Response("Not found", { status: 404 });
    });

    const messages = await loadI18nMessageBundle("ja-JP", ["shared", "common"], fetcher);

    expect(fetcher).toHaveBeenCalledWith(
      "https://i18n.example.test/ja/shared/shared.json",
      expect.anything()
    );
    expect(fetcher.mock.calls.some(([url]) => url.includes("tools-site/shared"))).toBe(false);
    expect(messages["shared.shell.home"]).toBe("ホーム");
    expect(messages["shared.action.close"]).toBe("Done");
    expect(messages["shared.settings.title"]).toBe(
      getLocalI18nMessages([])["shared.settings.title"]
    );
  });

  it("falls back to local English when the remote dictionaries are unavailable", async () => {
    const { getLocalI18nMessages, loadI18nMessageBundle } = await importRuntime();
    const fetcher = notFoundFetcher();

    await expect(loadI18nMessageBundle("ko-KR", ["shared", "tracker"], fetcher)).resolves.toEqual(
      getLocalI18nMessages(["tracker"])
    );
    expect(fetcher).toHaveBeenCalledWith(
      "https://i18n.example.test/ko/tools-site/tracker.json",
      expect.anything()
    );
  });

  it("never requests a dictionary for a locale that is no longer offered", async () => {
    const { loadI18nMessageBundle } = await importRuntime();
    const requested: string[] = [];
    const fetcher = vi.fn(async (input: string) => {
      requested.push(input);
      return new Response("Not found", { status: 404 });
    });

    await loadI18nMessageBundle("fr", ["shared", "tracker"], fetcher);
    expect(requested.length).toBeGreaterThan(0);
    expect(requested.every((url) => url.startsWith("https://i18n.example.test/en/"))).toBe(true);
  });
});

describe("tools-site server configuration", () => {
  it("normalizes only the Sekai API legacy /api suffix", () => {
    expect(getSekaiApiBaseUrl()).toBe("https://api.example.test");
    expect(getMasterApiBaseUrl()).toBe("https://master.example.test/api/v1");
  });
});
