import { describe, expect, it } from "vitest";
import {
  isClassicLocale,
  matchClassicLocale,
  resolveClassicLocale,
  toRebornLocale,
  type ClassicLocale
} from "./locales";

const offered: readonly ClassicLocale[] = [
  "en",
  "zh-CN",
  "zh-TW",
  "ja-JP",
  "ko-KR",
  "de",
  "es",
  "es-MX",
  "pt-BR",
  "yue"
];

describe("isClassicLocale", () => {
  it("knows the translation project's languages and nothing else", () => {
    expect(isClassicLocale("yue")).toBe(true);
    expect(isClassicLocale("pt-BR")).toBe(true);
    expect(isClassicLocale("pt-br")).toBe(false);
    expect(isClassicLocale("toString")).toBe(false);
  });
});

describe("toRebornLocale", () => {
  it("keeps Reborn's languages and reads Cantonese as Traditional Chinese", () => {
    expect(toRebornLocale("ja-JP")).toBe("ja-JP");
    expect(toRebornLocale("yue")).toBe("zh-TW");
  });

  it("uses English for a language Reborn does not have", () => {
    expect(toRebornLocale("de")).toBe("en");
  });
});

describe("matchClassicLocale", () => {
  it("matches nothing for an empty or missing tag", () => {
    expect(matchClassicLocale(undefined, offered)).toBeNull();
    expect(matchClassicLocale(null, offered)).toBeNull();
    expect(matchClassicLocale("  ", offered)).toBeNull();
  });

  it("matches an exact tag whatever its case and separator", () => {
    expect(matchClassicLocale(" PT_br ", offered)).toBe("pt-BR");
    expect(matchClassicLocale("es-mx", offered)).toBe("es-MX");
  });

  it("prefers the bare language, then any locale of that language", () => {
    expect(matchClassicLocale("es-AR", offered)).toBe("es");
    expect(matchClassicLocale("pt-PT", offered)).toBe("pt-BR");
    expect(matchClassicLocale("ja", offered)).toBe("ja-JP");
  });

  it("matches nothing for a language that is not offered or a malformed tag", () => {
    expect(matchClassicLocale("fr-FR", offered)).toBeNull();
    expect(matchClassicLocale("x-klingon", offered)).toBeNull();
    expect(matchClassicLocale("1234", offered)).toBeNull();
  });

  it("picks Cantonese when offered, unless the tag names Simplified script", () => {
    expect(matchClassicLocale("yue-HK", offered)).toBe("yue");
    expect(matchClassicLocale("zh-yue", offered)).toBe("yue");
    expect(matchClassicLocale("yue-Hans", offered)).toBe("zh-CN");
  });

  it("reads Cantonese as Traditional Chinese where Cantonese is not offered", () => {
    expect(matchClassicLocale("yue", ["en", "zh-TW"])).toBe("zh-TW");
  });

  it("picks the Chinese script by region and script", () => {
    expect(matchClassicLocale("zh-HK", offered)).toBe("zh-TW");
    expect(matchClassicLocale("zh-Hans-TW", offered)).toBe("zh-CN");
    expect(matchClassicLocale("cmn", offered)).toBe("zh-CN");
  });

  it("matches nothing for Chinese when that script is not offered", () => {
    expect(matchClassicLocale("zh-CN", ["en", "zh-TW"])).toBeNull();
  });
});

describe("resolveClassicLocale", () => {
  it("prefers a saved value over the browser languages", () => {
    expect(resolveClassicLocale(["de"], ["ja"], offered)).toBe("de");
  });

  it("skips unusable saved values and reads the browser languages in order", () => {
    expect(resolveClassicLocale([null, "fr", undefined], ["it", "ko", "ja"], offered)).toBe(
      "ko-KR"
    );
  });

  it("falls back to English without a match or browser languages", () => {
    expect(resolveClassicLocale([], null, offered)).toBe("en");
    expect(resolveClassicLocale(["fr"], undefined, offered)).toBe("en");
  });
});
