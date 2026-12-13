import { afterEach, describe, expect, it, vi } from "vitest";
import {
  activateUiLocale,
  getActivatedUiLocale,
  I18N_PENDING_ATTRIBUTE,
  resolveVisitorUiLocale,
  revealPendingUiText
} from "./client-locale";

const clearCookies = () => {
  document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
  document.cookie = "content_site_ui_locale=; Max-Age=0; Path=/";
};

const stubLanguages = (languages: readonly string[] | undefined) =>
  vi.spyOn(navigator, "languages", "get").mockReturnValue(languages as readonly string[]);

afterEach(() => {
  clearCookies();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute(I18N_PENDING_ATTRIBUTE);
});

describe("resolveVisitorUiLocale", () => {
  it("reads the shared cookie before the legacy cookie and the browser languages", () => {
    stubLanguages(["ja-JP"]);
    document.cookie = "content_site_ui_locale=zh-TW; Path=/";
    document.cookie = "sekai_ui_locale=ko; Path=/";
    expect(resolveVisitorUiLocale()).toBe("ko-KR");
  });

  it("reads the legacy cookie when the shared one is missing or unknown", () => {
    stubLanguages(["ja-JP"]);
    document.cookie = "sekai_ui_locale=pt-BR; Path=/";
    document.cookie = "content_site_ui_locale=zh-HK; Path=/";
    expect(resolveVisitorUiLocale()).toBe("zh-TW");
  });

  it("follows the browser languages without a saved locale", () => {
    stubLanguages(["fr-FR", "en-GB", "ja"]);
    expect(resolveVisitorUiLocale()).toBe("en");
  });

  it("uses the site default when nothing matches", () => {
    stubLanguages(["fr-FR"]);
    expect(resolveVisitorUiLocale()).toBe("zh-CN");
    stubLanguages(undefined);
    expect(resolveVisitorUiLocale()).toBe("zh-CN");
  });

  it("uses the site default when the browser languages cannot be read", () => {
    vi.spyOn(navigator, "languages", "get").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(resolveVisitorUiLocale()).toBe("zh-CN");
  });
});

describe("activated locale", () => {
  it("is null until activated", async () => {
    vi.resetModules();
    const fresh = await import("./client-locale");
    expect(fresh.getActivatedUiLocale()).toBeNull();
    fresh.activateUiLocale("ja-JP");
    expect(fresh.getActivatedUiLocale()).toBe("ja-JP");
  });

  it("keeps the last activated locale", () => {
    activateUiLocale("zh-TW");
    activateUiLocale("ko-KR");
    expect(getActivatedUiLocale()).toBe("ko-KR");
  });
});

it("reveals the pending UI text", () => {
  document.documentElement.setAttribute(I18N_PENDING_ATTRIBUTE, "");
  revealPendingUiText();
  expect(document.documentElement.hasAttribute(I18N_PENDING_ATTRIBUTE)).toBe(false);
});
