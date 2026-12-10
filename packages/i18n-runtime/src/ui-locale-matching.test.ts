import { describe, expect, it } from "vitest";
import {
  filterUiLocales,
  getUiLocaleDisplayNames,
  matchUiLocale,
  normalizeUiLocale,
  createRequestUiLocaleReader,
  findStoredUiLocale,
  resolveRequestUiLocale,
  resolveUiLocaleFromAcceptLanguage,
  suggestUiLocales,
  supportedUiLocales,
  uiLocaleEnglishNameByCode,
  uiLocaleNameByCode,
  varyOnDetectedUiLocale
} from "./index";

describe("uiLocaleEnglishNameByCode", () => {
  it("names every supported locale in English", () => {
    expect(Object.keys(uiLocaleEnglishNameByCode).sort()).toEqual([...supportedUiLocales].sort());
    for (const locale of supportedUiLocales) {
      expect(uiLocaleEnglishNameByCode[locale]).toMatch(/^[A-Z][A-Za-z ()]+$/);
    }
  });
});

describe("matchUiLocale", () => {
  it.each([
    ["ja-JP", "ja-JP"],
    ["JA-jp", "ja-JP"],
    ["es-419", "es-419"],
    ["pt_br", "pt-BR"],
    ["en", "en"],
    ["en-US", "en"],
    ["en-GB", "en"],
    ["ja", "ja-JP"],
    ["ko", "ko-KR"],
    ["ca", "ca-ES"],
    ["sk", "sk-SK"],
    ["vi", "vi-VN"],
    ["he", "he-IL"],
    ["iw", "he-IL"],
    ["iw-IL", "he-IL"],
    ["in", "id"],
    ["ar-EG", "ar"],
    ["de-CH-1996", "de"],
    ["fr-u-ca-gregory", "fr"]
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
    ["yue", "yue"],
    ["yue-HK", "yue"],
    ["yue-Hant-HK", "yue"],
    ["zh-yue", "yue"],
    ["zh-yue-HK", "yue"],
    ["cmn", "zh-CN"],
    ["cmn-Hans-CN", "zh-CN"],
    ["cmn-Hant-TW", "zh-TW"],
    ["cmn-TW", "zh-TW"],
    ["zh-cmn-Hant-TW", "zh-TW"]
  ])("matches Chinese tag %s to %s", (tag, expected) => {
    expect(matchUiLocale(tag)).toBe(expected);
  });

  it.each([
    ["es", "es"],
    ["es-ES", "es"],
    ["es-GQ", "es"],
    ["es-MX", "es-MX"],
    ["es-419", "es-419"],
    ["es-AR", "es-419"],
    ["es-CO", "es-419"],
    ["es-PR", "es-419"],
    ["es-US", "es-419"],
    ["es-VE", "es-419"],
    ["pt", "pt"],
    ["pt-PT", "pt"],
    ["pt-AO", "pt"],
    ["pt-BR", "pt-BR"]
  ])("matches Spanish and Portuguese tag %s to %s", (tag, expected) => {
    expect(matchUiLocale(tag)).toBe(expected);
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
    expect(resolveUiLocaleFromAcceptLanguage("de-DE,de;q=0.9,en-US;q=0.8,en;q=0.7")).toBe("de");
    expect(resolveUiLocaleFromAcceptLanguage("zh-TW,zh;q=0.9")).toBe("zh-TW");
  });

  it("keeps header order for equal q-values", () => {
    expect(resolveUiLocaleFromAcceptLanguage("ko;q=0.5, ja;q=0.5")).toBe("ko-KR");
  });

  it("ignores q=0, the wildcard, and malformed entries", () => {
    expect(resolveUiLocaleFromAcceptLanguage("fr;q=0, *, it;q=0.4")).toBe("it");
    expect(resolveUiLocaleFromAcceptLanguage("fr;q=abc, ;q=1, ;;, it;q=0.2")).toBe("it");
    expect(resolveUiLocaleFromAcceptLanguage("fr;q=1.5, nl;q=0.1")).toBe("nl");
    expect(resolveUiLocaleFromAcceptLanguage("fr; level=1; q=0.9")).toBe("fr");
  });

  it("uses the fallback when nothing matches", () => {
    expect(resolveUiLocaleFromAcceptLanguage(undefined)).toBe("en");
    expect(resolveUiLocaleFromAcceptLanguage("")).toBe("en");
    expect(resolveUiLocaleFromAcceptLanguage("*", "zh-CN")).toBe("zh-CN");
    expect(resolveUiLocaleFromAcceptLanguage("sw, am;q=0.5", "zh-CN")).toBe("zh-CN");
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
    expect(read({ cookies: both("xx", "yy"), request: request("fr") })).toEqual({
      locale: "fr",
      fromAcceptLanguage: true
    });
  });
});

describe("findStoredUiLocale", () => {
  it("returns the recognized stored locale or null", () => {
    expect(findStoredUiLocale("ja_jp")).toBe("ja-JP");
    expect(findStoredUiLocale("xx")).toBeNull();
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
    expect(resolveRequestUiLocale(undefined, "pt-BR,pt;q=0.9")).toEqual({
      locale: "pt-BR",
      fromAcceptLanguage: true
    });
    expect(resolveRequestUiLocale("not_a_locale", "es-AR")).toEqual({
      locale: "es-419",
      fromAcceptLanguage: true
    });
    expect(resolveRequestUiLocale("", null, "zh-CN")).toEqual({
      locale: "zh-CN",
      fromAcceptLanguage: true
    });
  });
});

describe("suggestUiLocales", () => {
  it("returns de-duplicated supported locales in preference order", () => {
    expect(suggestUiLocales(["en-US", "en", "ja", "zh-HK", "sw", "ko-KR"])).toEqual([
      "en",
      "ja-JP",
      "zh-TW"
    ]);
  });

  it("skips excluded locales and honors the limit", () => {
    expect(suggestUiLocales(["en-US", "ja", "ko"], { exclude: ["en"], limit: 1 })).toEqual([
      "ja-JP"
    ]);
    expect(suggestUiLocales(["en", "ja"], { limit: 0 })).toEqual([]);
    expect(suggestUiLocales([])).toEqual([]);
  });
});

describe("filterUiLocales", () => {
  it("returns every locale in registry order for an empty query", () => {
    expect(filterUiLocales("")).toEqual([...supportedUiLocales]);
    expect(filterUiLocales("   ")).toEqual([...supportedUiLocales]);
  });

  it("matches native names without case or diacritics", () => {
    expect(filterUiLocales("ESPANOL")).toEqual(["es", "es-419", "es-MX"]);
    expect(filterUiLocales("cestina")).toEqual(["cs"]);
    expect(filterUiLocales("日本")).toEqual(["ja-JP"]);
  });

  it("matches English names and codes", () => {
    expect(filterUiLocales("chinese")).toEqual(["zh-CN", "zh-TW"]);
    expect(filterUiLocales("portuguese")).toEqual(["pt-BR", "pt"]);
    expect(filterUiLocales("zh_tw")).toEqual(["zh-TW"]);
    expect(filterUiLocales("419")).toEqual(["es-419"]);
  });

  it("finds languages by a whole country or region code", () => {
    expect(filterUiLocales("JP")).toEqual(["ja-JP"]);
    expect(filterUiLocales("hk")).toEqual(["yue"]);
    expect(filterUiLocales("ua")).toEqual(["uk"]);
    expect(filterUiLocales("gb")).toEqual(["en"]);
    expect(filterUiLocales(" US ")).toEqual(["en", "ru"]);
    expect(filterUiLocales("cz")).toEqual(["cs"]);
  });

  it("lists exact matches first: the locale code, then a region code, then substrings", () => {
    expect(filterUiLocales("br")).toEqual(["pt-BR", "he-IL"]);
    expect(filterUiLocales("ES")[0]).toBe("es");
    expect(filterUiLocales("es")).toEqual(
      expect.arrayContaining(["ca-ES", "es", "es-419", "es-MX"])
    );
    expect(filterUiLocales("pt")).toEqual(["pt", "pt-BR"]);
    expect(filterUiLocales("tw")).toEqual(["zh-TW"]);
    expect(filterUiLocales("us")[0]).toBe("en");
    // Substring matches keep the registry order.
    expect(filterUiLocales("chinese")).toEqual(["zh-CN", "zh-TW"]);
  });

  it("does not match a partial country or region code", () => {
    // Neither the names nor the codes of Cantonese (HK) and Arabic (SA) contain these letters.
    expect(filterUiLocales("h")).not.toContain("yue");
    expect(filterUiLocales("k")).not.toContain("yue");
    expect(filterUiLocales("s")).not.toContain("ar");
  });

  it("matches extra display names in registry order", () => {
    expect(
      filterUiLocales("ドイツ", { displayNames: { de: "ドイツ語", "ja-JP": "日本語" } })
    ).toEqual(["de"]);
  });

  it("finds languages by their names in the current UI language", () => {
    const japaneseNames = getUiLocaleDisplayNames("ja-JP");
    expect(japaneseNames.de).toBe("ドイツ語");
    expect(filterUiLocales("ドイツ語", { displayNames: japaneseNames })).toEqual(["de"]);
    expect(filterUiLocales("allemand", { displayNames: getUiLocaleDisplayNames("fr") })).toEqual([
      "de"
    ]);
  });

  it("returns no display names for a locale the runtime cannot use", () => {
    expect(getUiLocaleDisplayNames("not a locale")).toEqual({});
  });

  it("returns nothing when no name matches", () => {
    expect(filterUiLocales("klingon")).toEqual([]);
  });

  it("finds every locale by its own native name", () => {
    for (const locale of supportedUiLocales) {
      expect(filterUiLocales(uiLocaleNameByCode[locale])).toContain(locale);
    }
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
