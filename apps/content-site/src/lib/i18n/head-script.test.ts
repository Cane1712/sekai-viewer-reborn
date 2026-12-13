import { afterEach, describe, expect, it, vi } from "vitest";
import { UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER } from "@platform/i18n-runtime";

const publicEnv = vi.hoisted(() => ({ PUBLIC_SEKAI_I18N_BASE_URL: "" }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get PUBLIC_SEKAI_I18N_BASE_URL() {
    return publicEnv.PUBLIC_SEKAI_I18N_BASE_URL;
  }
}));

const importHeadScript = async () => {
  vi.resetModules();
  return import("./head-script");
};

afterEach(() => {
  publicEnv.PUBLIC_SEKAI_I18N_BASE_URL = "";
});

describe("createI18nHeadScript", () => {
  it("writes the site's cookies and default, the dictionary host, and the route's files", async () => {
    const { createI18nHeadScript } = await importHeadScript();

    const script = createI18nHeadScript("/gacha/jp/1");

    expect(script).toContain('"cookies":["sekai_ui_locale","content_site_ui_locale"]');
    expect(script).toContain('"fallback":"zh-CN"');
    expect(script).toContain('"baseUrl":"https://sekai-world.github.io/sekai-i18n-reborn"');
    expect(script).toContain('"files":["shared/shared","common","gacha","error","server"]');
  });

  it("writes the configured dictionary host", async () => {
    publicEnv.PUBLIC_SEKAI_I18N_BASE_URL = " https://i18n.test/dictionaries/ ";
    const { createI18nHeadScript } = await importHeadScript();

    expect(createI18nHeadScript("/stamps/jp")).toContain(
      '"baseUrl":"https://i18n.test/dictionaries"'
    );
  });
});

describe("createI18nHeadScriptTransform", () => {
  it("fills the head script once and passes later chunks through", async () => {
    const { createI18nHeadScript, createI18nHeadScriptTransform } = await importHeadScript();
    const transform = createI18nHeadScriptTransform("/comics/jp");
    const head = `<head>${UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER}</head>`;

    expect(transform({ html: "<!doctype html>" })).toBe("<!doctype html>");
    expect(transform({ html: head })).toBe(`<head>${createI18nHeadScript("/comics/jp")}</head>`);
    expect(transform({ html: head })).toBe(head);
  });
});
