import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// Each test starts before activation, like a fresh page load.
const importUiText = async () => {
  vi.resetModules();
  return import("./index");
};

let cookie: string | (() => never) = "";
let languages: readonly string[] | undefined | (() => never) = [];
const attributes = new Set<string>();

beforeEach(() => {
  cookie = "";
  languages = [];
  attributes.clear();
  vi.stubGlobal("document", {
    get cookie() {
      return typeof cookie === "function" ? cookie() : cookie;
    },
    documentElement: { removeAttribute: (name: string) => attributes.delete(name) }
  });
  vi.stubGlobal("navigator", {
    get languages() {
      return typeof languages === "function" ? languages() : languages;
    }
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

const cookieNames = ["shared_locale", "site_locale"];

describe("resolveVisitorUiLocale", () => {
  it("reads the first recognized cookie, then the browser languages, then the default", async () => {
    const { resolveVisitorUiLocale } = await importUiText();
    languages = ["ja-JP"];
    cookie = "site_locale=zh-HK; shared_locale=ko";
    expect(resolveVisitorUiLocale(cookieNames, "en")).toBe("ko-KR");
    cookie = "shared_locale=pt-BR; site_locale=zh%2DHK";
    expect(resolveVisitorUiLocale(cookieNames, "en")).toBe("zh-TW");
    cookie = "shared_locale=%E0%A4%A";
    expect(resolveVisitorUiLocale(cookieNames, "en")).toBe("ja-JP");
    languages = ["fr"];
    expect(resolveVisitorUiLocale(cookieNames, "zh-CN")).toBe("zh-CN");
    languages = undefined;
    expect(resolveVisitorUiLocale(cookieNames, "en")).toBe("en");
  });

  it("uses what it can read when cookies or languages are blocked", async () => {
    const { resolveVisitorUiLocale } = await importUiText();
    const blocked = () => {
      throw new Error("blocked");
    };
    cookie = blocked;
    languages = ["ko"];
    expect(resolveVisitorUiLocale(cookieNames, "en")).toBe("ko-KR");
    languages = blocked;
    expect(resolveVisitorUiLocale(cookieNames, "zh-CN")).toBe("zh-CN");
  });
});

describe("activated locale", () => {
  it("is null until activated and keeps the last activated locale", async () => {
    const { activateUiLocale, getActivatedUiLocale } = await importUiText();
    expect(getActivatedUiLocale()).toBeNull();
    activateUiLocale("zh-TW");
    activateUiLocale("ko-KR");
    expect(getActivatedUiLocale()).toBe("ko-KR");
  });
});

it("reveals the pending UI text", async () => {
  const { I18N_PENDING_ATTRIBUTE, revealPendingUiText } = await importUiText();
  attributes.add(I18N_PENDING_ATTRIBUTE);
  revealPendingUiText();
  expect(attributes.has(I18N_PENDING_ATTRIBUTE)).toBe(false);
});

describe("loadUiText", () => {
  const english = { greeting: "Hello" };

  it("returns the bundled English on the server, even with a locale activated", async () => {
    const { activateUiLocale, loadUiText } = await importUiText();
    const loadBundle = vi.fn();
    activateUiLocale("ja-JP");

    await expect(loadUiText(false, loadBundle, english)).resolves.toEqual({
      uiLocale: "en",
      i18nMessages: english
    });
    expect(loadBundle).not.toHaveBeenCalled();
  });

  it("returns the bundled English in the browser until a locale is activated", async () => {
    const { loadUiText } = await importUiText();
    const loadBundle = vi.fn();

    await expect(loadUiText(true, loadBundle, english)).resolves.toEqual({
      uiLocale: "en",
      i18nMessages: english
    });
    expect(loadBundle).not.toHaveBeenCalled();
  });

  it("fetches nothing for an activated English", async () => {
    const { activateUiLocale, loadUiText } = await importUiText();
    const loadBundle = vi.fn();
    activateUiLocale("en");

    await expect(loadUiText(true, loadBundle, english)).resolves.toMatchObject({ uiLocale: "en" });
    expect(loadBundle).not.toHaveBeenCalled();
  });

  it("loads the activated locale's dictionary", async () => {
    const { activateUiLocale, loadUiText } = await importUiText();
    const loadBundle = vi.fn(async () => ({ greeting: "こんにちは" }));
    activateUiLocale("ja-JP");

    await expect(loadUiText(true, loadBundle, english)).resolves.toEqual({
      uiLocale: "ja-JP",
      i18nMessages: { greeting: "こんにちは" }
    });
    expect(loadBundle).toHaveBeenCalledWith("ja-JP");
  });

  it("answers for the language chosen while an earlier dictionary was loading", async () => {
    const { activateUiLocale, loadUiText } = await importUiText();
    let finishJapanese: (messages: { greeting: string }) => void = () => {};
    const loadBundle = vi.fn(
      () => new Promise<{ greeting: string }>((resolve) => (finishJapanese = resolve))
    );
    activateUiLocale("ja-JP");

    const result = loadUiText(true, loadBundle, english);
    activateUiLocale("en");
    finishJapanese({ greeting: "こんにちは" });

    await expect(result).resolves.toEqual({ uiLocale: "en", i18nMessages: english });
    expect(loadBundle).toHaveBeenCalledTimes(1);
  });

  it("falls back to the bundled English on a failure or after the budget", async () => {
    const { activateUiLocale, loadUiText } = await importUiText();
    activateUiLocale("ko-KR");

    await expect(
      loadUiText(true, () => Promise.reject(new Error("offline")), english)
    ).resolves.toEqual({ uiLocale: "ko-KR", i18nMessages: english });

    vi.useFakeTimers();
    const result = loadUiText(true, () => new Promise(() => {}), english);
    await vi.advanceTimersByTimeAsync(2_500);
    await expect(result).resolves.toEqual({ uiLocale: "ko-KR", i18nMessages: english });
  });
});
