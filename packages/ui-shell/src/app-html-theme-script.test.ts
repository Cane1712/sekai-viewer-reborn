import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  DEFAULT_THEME_NAME,
  legacyThemeNames,
  parseThemeName,
  themeNames
} from "./theme-controls.types";

// Each site's app.html applies the stored theme before first paint with an inline copy of
// the palette list and the legacy names. These tests run that copy and hold it to the module.
const sites = [
  ["content-site", "content_site_theme_name"],
  ["tools-site", "tools_site_theme_name"],
  ["media-lab-site", "media_lab_site_theme_name"]
] as const;

const inlineThemeScript = (site: string): string => {
  const html = readFileSync(resolve(process.cwd(), `../../apps/${site}/src/app.html`), "utf8");
  const script = new DOMParser()
    .parseFromString(html, "text/html")
    .querySelector("script:not([src])")?.textContent;
  if (!script) throw new Error(`No inline script in ${site}/src/app.html`);
  return script;
};

const clearCookie = () => {
  document.cookie = "sekai_theme_name=; Max-Age=0; Path=/";
};

afterEach(() => {
  clearCookie();
  localStorage.clear();
  document.documentElement.removeAttribute("data-theme");
});

const storedValues = [
  ...themeNames,
  ...Object.keys(legacyThemeNames),
  "unexpected",
  "constructor",
  "toString"
];

describe.each(sites)("the %s inline theme script", (site, storageKey) => {
  const run = new Function(inlineThemeScript(site)) as () => void;

  it("starts with the default palette when nothing is stored", () => {
    run();
    expect(document.documentElement.dataset.theme).toBe(DEFAULT_THEME_NAME);
  });

  it.each(storedValues)("reads the shared cookie %s as the module does", (value) => {
    document.cookie = `sekai_theme_name=${value}; Path=/`;
    run();
    expect(document.documentElement.dataset.theme).toBe(
      parseThemeName(value) ?? DEFAULT_THEME_NAME
    );
  });

  it.each(storedValues)("reads the legacy storage value %s as the module does", (value) => {
    localStorage.setItem(storageKey, value);
    run();
    expect(document.documentElement.dataset.theme).toBe(
      parseThemeName(value) ?? DEFAULT_THEME_NAME
    );
  });

  it("maps the earlier releases' palettes to their successors", () => {
    expect(legacyThemeNames).toEqual({ default: "miku", mint: "miku", sakura: "luka" });
    document.cookie = "sekai_theme_name=sakura; Path=/";
    run();
    expect(document.documentElement.dataset.theme).toBe("luka");
  });

  it("lets a valid shared cookie win over the legacy storage value", () => {
    document.cookie = "sekai_theme_name=kaito; Path=/";
    localStorage.setItem(storageKey, "sakura");
    run();
    expect(document.documentElement.dataset.theme).toBe("kaito");
  });
});
