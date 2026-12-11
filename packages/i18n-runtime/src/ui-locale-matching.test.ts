import { describe, expect, it } from "vitest";
import {
  matchUiLocale,
  normalizeUiLocale,
  createRequestUiLocaleReader,
  findStoredUiLocale,
  resolveRequestUiLocale,
  resolveUiLocaleFromAcceptLanguage,
  varyOnDetectedUiLocale
} from "./index";

describe("matchUiLocale", () => {
  it.each([
    ["ja-JP", "ja-JP"],
    ["JA-jp", "ja-JP"],
    ["ko_kr", "ko-KR"],
    ["en", "en"],
    ["en-US", "en"],
    ["en-GB", "en"],
    ["en-US-u-ca-gregory", "en"],
    ["ja", "ja-JP"],
    ["ko", "ko-KR"]
  ])("matches %s exactly or by language to %s", (tag, expected) => {
    expect(matchUiLocale(tag)).toBe(expected);
  });

  it.each([
    ["zh", "zh-CN"],
    ["zh-CN", "zh-CN"],
    ["zh-SG", "zh-CN"],
    ["zh-Hans", "zh-CN"],
    ["zh-Hans-HK", "zh-CN"],
    ["zh-TW", "zh-TW"],
    ["zh-HK", "zh-TW"],
    ["zh-MO", "zh-TW"],
    ["zh-Hant", "zh-TW"],
    ["zh-Hant-CN", "zh-TW"],
    ["zh-hant-tw", "zh-TW"],
    ["yue", "zh-TW"],
    ["YUE", "zh-TW"],
    ["yue-HK", "zh-TW"],
    ["yue-Hant-HK", "zh-TW"],
    ["zh-yue", "zh-TW"],
    ["zh-yue-HK", "zh-TW"],
    ["yue-Latn", "zh-TW"],
    ["yue-Hans", "zh-CN"],
    ["yue-Hans-CN", "zh-CN"],
    ["zh-yue-Hans", "zh-CN"],
    ["cmn", "zh-CN"],
    ["cmn-Hans-CN", "zh-CN"],
    ["cmn-Hant-TW", "zh-TW"],
    ["cmn-TW", "zh-TW"],
    ["zh-cmn-Hant-TW", "zh-TW"]
  ])("matches Chinese tag %s to %s", (tag, expected) => {
    expect(matchUiLocale(tag)).toBe(expected);
  });

  it.each([
    ["es"],
    ["es-419"],
    ["es-MX"],
    ["pt-BR"],
    ["pt"],
    ["fr-u-ca-gregory"],
    ["de-CH-1996"],
    ["ar-EG"],
    ["he"],
    ["iw"],
    ["in"],
    ["vi-VN"]
  ])("returns null for %s, a language that is not a UI locale", (tag) => {
    expect(matchUiLocale(tag)).toBeNull();
  });

  it.each([[undefined], [null], [""], ["  "], ["*"], ["x-klingon"], ["i-default"], ["sw"], ["1a"]])(
    "returns null for %s",
    (tag) => {
      expect(matchUiLocale(tag)).toBeNull();
    }
  );
});

describe("resolveUiLocaleFromAcceptLanguage", () => {
  it("returns the first supported language in q-value order", () => {
    expect(resolveUiLocaleFromAcceptLanguage("sw, ja;q=0.8, en;q=0.9")).toBe("en");
    expect(resolveUiLocaleFromAcceptLanguage("de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7")).toBe("en");
    expect(resolveUiLocaleFromAcceptLanguage("fr-FR,fr;q=0.9,ja;q=0.8")).toBe("ja-JP");
    expect(resolveUiLocaleFromAcceptLanguage("yue-HK,en;q=0.8")).toBe("zh-TW");
    expect(resolveUiLocaleFromAcceptLanguage("zh-TW,zh;q=0.9")).toBe("zh-TW");
  });

  it("keeps header order for equal q-values", () => {
    expect(resolveUiLocaleFromAcceptLanguage("ko;q=0.5, ja;q=0.5")).toBe("ko-KR");
  });

  it("ignores q=0, the wildcard, and malformed entries", () => {
    expect(resolveUiLocaleFromAcceptLanguage("ja;q=0, *, ko;q=0.4")).toBe("ko-KR");
    expect(resolveUiLocaleFromAcceptLanguage("ja;q=abc, ;q=1, ;;, ko;q=0.2")).toBe("ko-KR");
    expect(resolveUiLocaleFromAcceptLanguage("ja;q=1.5, zh-TW;q=0.1")).toBe("zh-TW");
    expect(resolveUiLocaleFromAcceptLanguage("ja; level=1; q=0.9")).toBe("ja-JP");
  });

  it("uses the fallback when nothing matches", () => {
    expect(resolveUiLocaleFromAcceptLanguage(undefined)).toBe("en");
    expect(resolveUiLocaleFromAcceptLanguage("")).toBe("en");
    expect(resolveUiLocaleFromAcceptLanguage("*", "zh-CN")).toBe("zh-CN");
    expect(resolveUiLocaleFromAcceptLanguage("sw, am;q=0.5", "zh-CN")).toBe("zh-CN");
    expect(resolveUiLocaleFromAcceptLanguage("fr-FR,fr;q=0.9")).toBe("en");
  });
});

describe("createRequestUiLocaleReader", () => {
  const cookies = (value?: string) => ({
    get: (name: string) => (name === "site_locale" ? value : undefined)
  });
  const request = (header: string | null) => ({ headers: { get: () => header } });

  it("reads the named cookie before the Accept-Language header", () => {
    const read = createRequestUiLocaleReader("site_locale");
    expect(read({ cookies: cookies("ja-JP"), request: request("fr") })).toEqual({
      locale: "ja-JP",
      fromAcceptLanguage: false
    });
  });

  it("detects from the header, then uses the site's fallback", () => {
    const read = createRequestUiLocaleReader("site_locale", "zh-CN");
    expect(read({ cookies: cookies(), request: request("ko") })).toEqual({
      locale: "ko-KR",
      fromAcceptLanguage: true
    });
    expect(read({ cookies: cookies(), request: request("xx") }).locale).toBe("zh-CN");
    expect(read({ cookies: cookies() }).locale).toBe("zh-CN");
    expect(createRequestUiLocaleReader("site_locale")({ cookies: cookies() }).locale).toBe("en");
  });

  it("reads the first cookie holding a recognized locale", () => {
    const read = createRequestUiLocaleReader(["shared_locale", "site_locale"]);
    const both = (shared?: string, site?: string) => ({
      get: (name: string) =>
        name === "shared_locale" ? shared : name === "site_locale" ? site : undefined
    });

    expect(read({ cookies: both("ko", "ja-JP") }).locale).toBe("ko-KR");
    expect(read({ cookies: both(undefined, "ja-JP") }).locale).toBe("ja-JP");
    expect(read({ cookies: both("xx", "ja-JP") }).locale).toBe("ja-JP");
    expect(read({ cookies: both("xx", "yy"), request: request("ko") })).toEqual({
      locale: "ko-KR",
      fromAcceptLanguage: true
    });
  });
});

describe("findStoredUiLocale", () => {
  it("returns the recognized stored locale or null", () => {
    expect(findStoredUiLocale("ja_jp")).toBe("ja-JP");
    expect(findStoredUiLocale("xx")).toBeNull();
    expect(findStoredUiLocale("zh")).toBe("zh-CN");
  });

  it("reads a saved Cantonese preference as Traditional Chinese", () => {
    for (const value of ["yue", "YUE", "yue-HK", "yue_hk"]) {
      expect(findStoredUiLocale(value)).toBe("zh-TW");
    }
    expect(findStoredUiLocale("yue-Hans")).toBe("zh-CN");
  });

  it("reads a saved Chinese tag by script and region, like a browser tag", () => {
    for (const value of ["zh-HK", "zh_mo", "zh-Hant", "zh-hant-cn", "zh-yue", "cmn-Hant-TW"]) {
      expect(findStoredUiLocale(value)).toBe("zh-TW");
    }
    for (const value of ["zh", "ZH", "zh-SG", "zh-Hans-HK", "cmn"]) {
      expect(findStoredUiLocale(value)).toBe("zh-CN");
    }
  });

  it("does not recognize a saved locale that is no longer offered", () => {
    for (const value of ["fr", "de", "es", "es-419", "pt-BR", "ar", "he-IL", "vi-VN", "ca-ES"]) {
      expect(findStoredUiLocale(value)).toBeNull();
    }
    expect(findStoredUiLocale(undefined)).toBeNull();
  });
});

describe("resolveRequestUiLocale", () => {
  it("lets a recognized saved preference win over the header", () => {
    expect(resolveRequestUiLocale("ja-JP", "fr-FR,fr;q=0.9")).toEqual({
      locale: "ja-JP",
      fromAcceptLanguage: false
    });
    // The saved value is read exactly like normalizeUiLocale reads it.
    expect(resolveRequestUiLocale("zh-hant", "fr")).toEqual({
      locale: normalizeUiLocale("zh-hant"),
      fromAcceptLanguage: false
    });
  });

  it("detects from the header when the saved preference is missing or unknown", () => {
    expect(resolveRequestUiLocale(undefined, "zh-HK,zh;q=0.9")).toEqual({
      locale: "zh-TW",
      fromAcceptLanguage: true
    });
    expect(resolveRequestUiLocale("not_a_locale", "ko-KR")).toEqual({
      locale: "ko-KR",
      fromAcceptLanguage: true
    });
    expect(resolveRequestUiLocale("", null, "zh-CN")).toEqual({
      locale: "zh-CN",
      fromAcceptLanguage: true
    });
  });

  it("treats a saved dropped locale as no preference", () => {
    expect(resolveRequestUiLocale("fr", "es-ES,es;q=0.9,ja;q=0.8")).toEqual({
      locale: "ja-JP",
      fromAcceptLanguage: true
    });
    expect(resolveRequestUiLocale("pt-BR", "pt-BR,pt;q=0.9")).toEqual({
      locale: "en",
      fromAcceptLanguage: true
    });
    expect(resolveRequestUiLocale("yue", "en")).toEqual({
      locale: "zh-TW",
      fromAcceptLanguage: false
    });
  });
});

describe("varyOnDetectedUiLocale", () => {
  const response = (contentType: string) =>
    new Response("", { headers: { "content-type": contentType, vary: "Accept-Encoding" } });

  it("varies detected pages and page data on Accept-Language", () => {
    expect(
      varyOnDetectedUiLocale(response("text/html; charset=utf-8"), {
        fromAcceptLanguage: true,
        isDataRequest: false
      }).headers.get("vary")
    ).toBe("Accept-Encoding, Accept-Language");
    expect(
      varyOnDetectedUiLocale(response("application/json"), {
        fromAcceptLanguage: true,
        isDataRequest: true
      }).headers.get("vary")
    ).toBe("Accept-Encoding, Accept-Language");
  });

  it("varies a localized response of any type when asked", () => {
    expect(
      varyOnDetectedUiLocale(response("application/json"), {
        fromAcceptLanguage: true,
        localized: true
      }).headers.get("vary")
    ).toBe("Accept-Encoding, Accept-Language");
    expect(
      varyOnDetectedUiLocale(response("application/json"), {
        fromAcceptLanguage: false,
        localized: true
      }).headers.get("vary")
    ).toBe("Accept-Encoding");
  });

  it("leaves saved-locale responses and other content unchanged", () => {
    expect(
      varyOnDetectedUiLocale(response("text/html"), {
        fromAcceptLanguage: false,
        isDataRequest: true
      }).headers.get("vary")
    ).toBe("Accept-Encoding");
    expect(
      varyOnDetectedUiLocale(new Response(""), {
        fromAcceptLanguage: true,
        isDataRequest: false
      }).headers.get("vary")
    ).toBeNull();
  });
});
