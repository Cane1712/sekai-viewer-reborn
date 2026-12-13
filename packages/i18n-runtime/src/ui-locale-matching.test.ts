import { describe, expect, it } from "vitest";
import {
  matchUiLocale,
  findStoredUiLocale,
  resolveBrowserUiLocale,
  supportedUiLocales,
  uiLocaleByPrimaryLanguage,
  uiLocaleNameByCode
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

describe("resolveBrowserUiLocale", () => {
  it("reads the first recognized saved value before the browser languages", () => {
    expect(resolveBrowserUiLocale([undefined, "nope", "ko_kr", "ja"], ["zh-TW"], "zh-CN")).toBe(
      "ko-KR"
    );
  });

  it("takes the first supported browser language in order", () => {
    expect(resolveBrowserUiLocale([null], ["sw", "zh-HK", "en-US"], "en")).toBe("zh-TW");
    expect(resolveBrowserUiLocale([], ["fr-FR", "ja-JP"], "zh-CN")).toBe("ja-JP");
  });

  it("uses the fallback when nothing is recognized", () => {
    expect(resolveBrowserUiLocale(["pt-BR"], ["fr"], "zh-CN")).toBe("zh-CN");
    expect(resolveBrowserUiLocale([], undefined)).toBe("en");
    expect(resolveBrowserUiLocale([], null, "ja-JP")).toBe("ja-JP");
  });
});

describe("uiLocaleNameByCode", () => {
  it("provides a non-empty native name for every shared locale, in registry order", () => {
    expect(Object.keys(uiLocaleNameByCode)).toEqual(supportedUiLocales);
    expect(Object.values(uiLocaleNameByCode).every((name) => name.length > 0)).toBe(true);
    expect(uiLocaleNameByCode["ja-JP"]).toBe("日本語");
    expect(uiLocaleNameByCode["zh-TW"]).toBe("繁體中文");
  });
});

describe("uiLocaleByPrimaryLanguage", () => {
  it("maps every language but Chinese to its locale, like matchUiLocale", () => {
    expect(uiLocaleByPrimaryLanguage).toEqual({ en: "en", ja: "ja-JP", ko: "ko-KR" });
    for (const [language, locale] of Object.entries(uiLocaleByPrimaryLanguage)) {
      expect(matchUiLocale(language)).toBe(locale);
    }
  });
});
