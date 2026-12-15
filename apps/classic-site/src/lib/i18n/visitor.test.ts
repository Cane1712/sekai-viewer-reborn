import { afterEach, describe, expect, it, vi } from "vitest";
import { resolveVisitorClassicLocale } from "./visitor";

const clearCookie = (name: string): void => {
  document.cookie = `${name}=; path=/; max-age=0`;
};

describe("resolveVisitorClassicLocale", () => {
  afterEach(() => {
    vi.restoreAllMocks();
    clearCookie("sekai_ui_locale");
    clearCookie("content_site_ui_locale");
  });

  const languages = (values: readonly string[]) =>
    vi.spyOn(navigator, "languages", "get").mockReturnValue(values);

  it("takes the shared locale cookie first", () => {
    document.cookie = "sekai_ui_locale=ko-KR; path=/";
    languages(["ja"]);
    expect(resolveVisitorClassicLocale()).toBe("ko-KR");
  });

  it("reads Reborn's older locale cookie", () => {
    document.cookie = "content_site_ui_locale=zh-TW; path=/";
    languages(["ja"]);
    expect(resolveVisitorClassicLocale()).toBe("zh-TW");
  });

  it("follows the browser languages without a saved locale", () => {
    languages(["xx", "ja-JP"]);
    expect(resolveVisitorClassicLocale()).toBe("ja-JP");
  });

  it("uses English when the browser languages cannot be read", () => {
    vi.spyOn(navigator, "languages", "get").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(resolveVisitorClassicLocale()).toBe("en");
  });
});
