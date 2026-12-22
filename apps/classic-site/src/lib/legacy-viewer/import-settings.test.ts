import { runInNewContext } from "node:vm";
import { describe, expect, it, vi } from "vitest";

vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_SHARED_COOKIE_DOMAIN: "sekai.best"
}));

import { createClassicHeadScriptTransform } from "#classic/i18n/head-script.js";
import appHtml from "../../app.html?raw";
import { createLegacySettingsConfig, createLegacySettingsScript } from "./import-settings";
import { updateLegacySetting } from "./saved-settings";

type Visit = {
  settings?: unknown;
  cookie?: string;
  storage?: Record<string, string>;
  url?: string;
};

const run = ({ settings, cookie = "", storage = {}, url = "https://sekai.best/" }: Visit) => {
  const saved = new Map(Object.entries(storage));
  if (settings !== undefined) {
    saved.set("settings", typeof settings === "string" ? settings : JSON.stringify(settings));
  }
  const written: string[] = [];
  const document = {
    get cookie() {
      return cookie;
    },
    set cookie(value: string) {
      written.push(value);
    }
  };
  const code = createLegacySettingsScript().replace(/^<script>\n|\n<\/script>$/g, "");
  runInNewContext(code, {
    document,
    location: new URL(url),
    localStorage: {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => saved.set(key, value)
    }
  });
  const display = saved.get("content_site_content_display_settings");
  return { written, display: display === undefined ? null : JSON.parse(display) };
};

const legacySettings = {
  displayMode: "dark",
  region: "en",
  lang: "ja",
  contentTransMode: "original",
  isShowSpoiler: true,
  isSpoilerMosaicked: false
};
const names = (written: string[]) => written.map((cookie) => cookie.split(";")[0]);

describe("the original viewer's settings", () => {
  it("become the settings every site shares", () => {
    const { written, display } = run({ settings: legacySettings });
    expect(names(written)).toEqual([
      "sekai_theme_mode=dark",
      "sekai_preferred_region=en",
      "sekai_ui_locale=ja-JP",
      "sekai_content_trans_mode=original"
    ]);
    expect(written[0]).toBe(
      "sekai_theme_mode=dark; Path=/; Max-Age=31536000; SameSite=Lax; Domain=sekai.best; Secure"
    );
    expect(display).toEqual({ showSpoilerContent: true, mosaickedSpoilerContent: false });
  });

  it("stay on the host when it is outside the shared domain", () => {
    const { written } = run({ settings: legacySettings, url: "http://localhost:4105/" });
    expect(written[0]).toBe("sekai_theme_mode=dark; Path=/; Max-Age=31536000; SameSite=Lax");
  });

  it("never replace a choice already saved here or on a Reborn site", () => {
    const { written, display } = run({
      settings: legacySettings,
      cookie: "sekai_theme_mode=light; content_site_ui_locale=en",
      storage: {
        content_site_preferred_region: "tw",
        classic_content_trans_mode: "both",
        content_site_content_display_settings: '{"showSpoilerContent":false}'
      }
    });
    expect(written).toEqual([]);
    expect(display).toEqual({ showSpoilerContent: false });
  });

  it.each([
    ["ca_ES", "ca-ES"],
    ["vi_VN", "vi-VN"],
    ["ko", "ko-KR"],
    ["pt-BR", "pt-BR"]
  ])("map the language %s to %s", (lang, locale) => {
    expect(names(run({ settings: { lang } }).written)).toEqual([`sekai_ui_locale=${locale}`]);
  });

  it("leave out values these sites do not know", () => {
    expect(run({ settings: { lang: "", region: "constructor", displayMode: 1 } }).written).toEqual(
      []
    );
  });

  it.each([undefined, "null", "{broken", { enableLlmTranslation: true }])(
    "do nothing for a visitor without them (%j)",
    (settings) => {
      expect(run({ settings })).toEqual({ written: [], display: null });
    }
  );

  it("are copied before any other script of the page reads a setting", () => {
    const html = createClassicHeadScriptTransform("/")({ html: appHtml });
    expect(html).not.toContain("%classic.");
    const copied = html.indexOf("cookieMaxAge");
    expect(copied).toBeGreaterThan(-1);
    expect(copied).toBeLessThan(html.indexOf('readCookie("sekai_theme_mode")'));
    expect(copied).toBeLessThan(html.indexOf("regionStorageKeys"));
  });

  it("are not copied while at the defaults the original viewer saved for everyone", () => {
    const settings = {
      displayMode: "auto",
      region: "jp",
      contentTransMode: "both",
      isShowSpoiler: false,
      isSpoilerMosaicked: true
    };
    expect(run({ settings })).toEqual({ written: [], display: null });
  });

  it("know every other region and only offered languages", () => {
    const byField = new Map(createLegacySettingsConfig().settings.map((s) => [s.field, s.values]));
    expect(Object.keys(byField.get("region") ?? {}).sort()).toEqual(["cn", "en", "kr", "tw"]);
    expect(byField.get("lang")).not.toHaveProperty("bg");
  });

  it("follow a later choice, so a dropped cookie does not bring the old one back", () => {
    const stored = { ...legacySettings, llmConfigs: { gemini: { apiKey: "key" } } };
    localStorage.setItem("settings", JSON.stringify(stored));
    updateLegacySetting("lang", "ko-KR");
    updateLegacySetting("displayMode", "auto");
    const settings = JSON.parse(localStorage.getItem("settings") ?? "null");
    expect(settings).toEqual({ ...stored, lang: "ko-KR", displayMode: "auto" });
    const saved = names(run({ settings }).written);
    expect(saved).toContain("sekai_ui_locale=ko-KR");
    expect(saved.some((cookie) => cookie?.startsWith("sekai_theme_mode"))).toBe(false);
  });

  it("are not created by a choice made here", () => {
    localStorage.setItem("settings", JSON.stringify({ enableLlmTranslation: true }));
    updateLegacySetting("lang", "en");
    expect(localStorage.getItem("settings")).toBe('{"enableLlmTranslation":true}');
    localStorage.removeItem("settings");
    updateLegacySetting("lang", "en");
    expect(localStorage.getItem("settings")).toBeNull();
  });
});
