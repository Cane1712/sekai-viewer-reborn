import { afterEach, describe, expect, it, vi } from "vitest";
import {
  buildSharedSettingCookie,
  envCookieDomain,
  loadSharedTheme,
  migrateSharedSettingCookie,
  normalizeSharedCookieDomain,
  readCookie,
  resolveSharedSetting,
  saveSharedTheme,
  SHARED_PREFERRED_REGION_COOKIE_NAME,
  SHARED_SETTING_COOKIE_MAX_AGE_SECONDS,
  SHARED_THEME_MODE_COOKIE_NAME,
  SHARED_THEME_NAME_COOKIE_NAME,
  SHARED_UI_LOCALE_COOKIE_NAME,
  readDocumentCookie,
  resolveSharedCookieDomain,
  writeSharedSettingCookie
} from "./shared-settings";

const legacyThemeKeys = { name: "test_site_theme_name", mode: "test_site_theme_mode" };
const parseRegion = (value: string): "jp" | "en" | null =>
  value === "jp" || value === "en" ? value : null;

const clearCookies = (): void => {
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; Max-Age=0; Path=/`;
  }
};

afterEach(() => {
  vi.restoreAllMocks();
  clearCookies();
  localStorage.clear();
});

describe("shared setting names", () => {
  it("uses the same cookie names on every site", () => {
    expect([
      SHARED_UI_LOCALE_COOKIE_NAME,
      SHARED_THEME_NAME_COOKIE_NAME,
      SHARED_THEME_MODE_COOKIE_NAME,
      SHARED_PREFERRED_REGION_COOKIE_NAME
    ]).toEqual([
      "sekai_ui_locale",
      "sekai_theme_name",
      "sekai_theme_mode",
      "sekai_preferred_region"
    ]);
    expect(SHARED_SETTING_COOKIE_MAX_AGE_SECONDS).toBe(31_536_000);
  });
});

describe("normalizeSharedCookieDomain", () => {
  it.each([
    ["sekai.best", "sekai.best"],
    [" Tailb18840.TS.net ", "tailb18840.ts.net"],
    [".sekai.best", "sekai.best"]
  ])("accepts the hostname %j", (input, expected) => {
    expect(normalizeSharedCookieDomain(input)).toBe(expected);
  });

  it.each([
    undefined,
    null,
    "",
    "localhost",
    "https://sekai.best",
    "sekai.best; Secure",
    "sekai.best/path",
    "-sekai.best",
    "sekai..best",
    "sekai_best.com",
    `${"a".repeat(64)}.best`,
    `${"a.".repeat(127)}best`
  ])("rejects %j", (input) => {
    expect(normalizeSharedCookieDomain(input)).toBeNull();
  });
});

describe("envCookieDomain", () => {
  it("keeps an unset or blank value optional and returns the normalized hostname", () => {
    expect(envCookieDomain(undefined)).toBe("");
    expect(envCookieDomain("  ")).toBe("");
    expect(envCookieDomain("sekai.best")).toBe("sekai.best");
    expect(envCookieDomain(" .Sekai.Best ")).toBe("sekai.best");
  });

  it("rejects an IP address", () => {
    expect(normalizeSharedCookieDomain("127.0.0.1")).toBeNull();
    expect(() => envCookieDomain("10.0.0.1")).toThrow();
  });

  it("rejects anything but a hostname without echoing the value", () => {
    expect(() => envCookieDomain("sekai.best; rejected-marker")).toThrow(
      /^Value must be a hostname such as example\.com\.$/
    );
  });
});

describe("buildSharedSettingCookie", () => {
  it("builds a host-only cookie without a domain", () => {
    expect(buildSharedSettingCookie("sekai_ui_locale", "ja-JP")).toBe(
      "sekai_ui_locale=ja-JP; Path=/; Max-Age=31536000; SameSite=Lax"
    );
  });

  it("adds the shared domain and Secure when configured", () => {
    expect(
      buildSharedSettingCookie("sekai_theme_mode", "dark", { domain: "Sekai.Best", secure: true })
    ).toBe(
      "sekai_theme_mode=dark; Path=/; Max-Age=31536000; SameSite=Lax; Domain=sekai.best; Secure"
    );
  });

  it("drops an invalid domain and encodes the value", () => {
    expect(
      buildSharedSettingCookie("sekai_theme_name", "a;b", { domain: "evil.test; Path=/x" })
    ).toBe("sekai_theme_name=a%3Bb; Path=/; Max-Age=31536000; SameSite=Lax");
  });
});

describe("readCookie", () => {
  it("reads and decodes one cookie", () => {
    expect(readCookie("a=1; sekai_ui_locale=zh-CN; b=2", "sekai_ui_locale")).toBe("zh-CN");
    expect(readCookie("sekai_theme_name=a%3Bb", "sekai_theme_name")).toBe("a;b");
  });

  it("returns null when absent or not decodable", () => {
    expect(readCookie("", "sekai_ui_locale")).toBeNull();
    expect(readCookie("xsekai_ui_locale=en", "sekai_ui_locale")).toBeNull();
    expect(readCookie("sekai_ui_locale=%", "sekai_ui_locale")).toBeNull();
  });
});

describe("resolveSharedSetting", () => {
  it("lets a valid shared value win over the legacy value", () => {
    expect(resolveSharedSetting("en", "jp", parseRegion)).toEqual({ value: "en", migrate: false });
  });

  it("falls back to a valid legacy value and marks it for migration", () => {
    expect(resolveSharedSetting(undefined, "jp", parseRegion)).toEqual({
      value: "jp",
      migrate: true
    });
  });

  it("uses the legacy value but keeps a shared value it cannot parse", () => {
    // The shared value may come from a newer release of another site.
    expect(resolveSharedSetting("xx", "jp", parseRegion)).toEqual({ value: "jp", migrate: false });
  });

  it("returns null when neither value is valid", () => {
    expect(resolveSharedSetting(null, "xx", parseRegion)).toEqual({ value: null, migrate: false });
    expect(resolveSharedSetting(undefined, null, parseRegion)).toEqual({
      value: null,
      migrate: false
    });
  });
});

describe("browser helpers", () => {
  const onHost = (hostname: string): void => {
    vi.spyOn(window, "location", "get").mockReturnValue({ ...window.location, hostname });
  };

  it("resolves the domain only for hosts that belong to it", () => {
    expect(resolveSharedCookieDomain("sekai.best", "tools.sekai.best")).toBe("sekai.best");
    expect(resolveSharedCookieDomain("sekai.best", "SEKAI.best")).toBe("sekai.best");
    expect(resolveSharedCookieDomain("sekai.best", "notsekai.best")).toBeNull();
    expect(resolveSharedCookieDomain("sekai.best", "localhost")).toBeNull();
    expect(resolveSharedCookieDomain("", "tools.sekai.best")).toBeNull();
  });

  it("writes the domain cookie without Secure on plain http and expires the host-only one", () => {
    onHost("tools.sekai.best");
    const cookieSetter = vi.spyOn(document, "cookie", "set");
    writeSharedSettingCookie("sekai_ui_locale", "en", "sekai.best");
    expect(cookieSetter.mock.calls).toEqual([
      ["sekai_ui_locale=; Path=/; Max-Age=0; SameSite=Lax"],
      ["sekai_ui_locale=en; Path=/; Max-Age=31536000; SameSite=Lax; Domain=sekai.best"]
    ]);
  });

  it("keeps a host-only cookie on a host outside the configured domain", () => {
    onHost("preview.example.net");
    const cookieSetter = vi.spyOn(document, "cookie", "set");
    writeSharedSettingCookie("sekai_ui_locale", "en", "sekai.best");
    expect(cookieSetter.mock.calls).toEqual([
      ["sekai_ui_locale=en; Path=/; Max-Age=31536000; SameSite=Lax"]
    ]);
  });

  it("survives documents that cannot use cookies", () => {
    const getter = vi.spyOn(document, "cookie", "get").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    const setter = vi.spyOn(document, "cookie", "set").mockImplementation(() => {
      throw new DOMException("blocked", "SecurityError");
    });
    expect(readDocumentCookie()).toBe("");
    expect(
      migrateSharedSettingCookie(SHARED_PREFERRED_REGION_COOKIE_NAME, "jp", parseRegion, undefined)
    ).toBe("jp");
    getter.mockRestore();
    setter.mockRestore();
  });

  it("writes the cookie with Secure on https", () => {
    vi.spyOn(window, "location", "get").mockReturnValue({
      ...window.location,
      protocol: "https:"
    });
    const cookieSetter = vi.spyOn(document, "cookie", "set");
    writeSharedSettingCookie("sekai_ui_locale", "en", "");
    expect(cookieSetter).toHaveBeenCalledWith(
      "sekai_ui_locale=en; Path=/; Max-Age=31536000; SameSite=Lax; Secure"
    );
  });

  it("copies a legacy value to the shared cookie and keeps the legacy value", () => {
    document.cookie = "test_site_region=jp; Path=/";
    expect(
      migrateSharedSettingCookie(SHARED_PREFERRED_REGION_COOKIE_NAME, "jp", parseRegion, undefined)
    ).toBe("jp");
    expect(document.cookie).toContain("sekai_preferred_region=jp");
    expect(document.cookie).toContain("test_site_region=jp");

    // The shared value now wins over a different legacy value, and is renewed on read.
    const cookieSetter = vi.spyOn(document, "cookie", "set");
    expect(
      migrateSharedSettingCookie(SHARED_PREFERRED_REGION_COOKIE_NAME, "en", parseRegion, undefined)
    ).toBe("jp");
    expect(cookieSetter.mock.calls).toEqual([
      ["sekai_preferred_region=jp; Path=/; Max-Age=31536000; SameSite=Lax"]
    ]);
  });

  it("does not overwrite a shared value it cannot parse", () => {
    document.cookie = "sekai_preferred_region=xx; Path=/";
    const cookieSetter = vi.spyOn(document, "cookie", "set");
    expect(
      migrateSharedSettingCookie(SHARED_PREFERRED_REGION_COOKIE_NAME, "jp", parseRegion, undefined)
    ).toBe("jp");
    expect(cookieSetter).not.toHaveBeenCalled();
  });

  it("returns null without writing when nothing is saved", () => {
    const cookieSetter = vi.spyOn(document, "cookie", "set");
    expect(
      migrateSharedSettingCookie(SHARED_PREFERRED_REGION_COOKIE_NAME, null, parseRegion, undefined)
    ).toBeNull();
    expect(cookieSetter).not.toHaveBeenCalled();
  });

  it("loads the default theme when nothing is saved", () => {
    expect(loadSharedTheme(legacyThemeKeys, undefined)).toEqual({ name: "miku", mode: "auto" });
    expect(document.cookie).toBe("");
  });

  it("migrates the legacy theme from localStorage to the shared cookies", () => {
    localStorage.setItem(legacyThemeKeys.name, "kaito");
    localStorage.setItem(legacyThemeKeys.mode, "dark");

    expect(loadSharedTheme(legacyThemeKeys, undefined)).toEqual({ name: "kaito", mode: "dark" });
    expect(document.cookie).toContain("sekai_theme_name=kaito");
    expect(document.cookie).toContain("sekai_theme_mode=dark");
    expect(localStorage.getItem(legacyThemeKeys.name)).toBe("kaito");
  });

  it.each([
    ["default", "miku"],
    ["mint", "miku"],
    ["sakura", "luka"]
  ])("reads an earlier release's %s palette from storage as %s", (legacy, name) => {
    localStorage.setItem(legacyThemeKeys.name, legacy);

    expect(loadSharedTheme(legacyThemeKeys, undefined).name).toBe(name);
    expect(document.cookie).toContain(`sekai_theme_name=${name}`);
    expect(localStorage.getItem(legacyThemeKeys.name)).toBe(legacy);
  });

  it("rewrites an earlier release's shared palette as its successor", () => {
    document.cookie = "sekai_theme_name=sakura; Path=/";

    expect(loadSharedTheme(legacyThemeKeys, undefined).name).toBe("luka");
    expect(document.cookie).toContain("sekai_theme_name=luka");
  });

  it("prefers the shared theme cookies over legacy storage", () => {
    localStorage.setItem(legacyThemeKeys.name, "mint");
    localStorage.setItem(legacyThemeKeys.mode, "dark");
    saveSharedTheme("rin", "light", undefined);

    expect(loadSharedTheme(legacyThemeKeys, undefined)).toEqual({ name: "rin", mode: "light" });
    expect(localStorage.getItem(legacyThemeKeys.mode)).toBe("dark");
  });

  it("ignores unavailable storage", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    expect(loadSharedTheme(legacyThemeKeys, undefined)).toEqual({ name: "miku", mode: "auto" });
  });
});
