// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  applyDocumentTheme,
  LEGACY_THEME_STORAGE_KEYS,
  loadTheme,
  normalizeThemeMode,
  normalizeThemeName,
  resolveThemeMode,
  saveTheme
} from "./theme";

afterEach(() => {
  vi.restoreAllMocks();
  localStorage.clear();
});

describe("media-lab-site theme preferences", () => {
  it("reads the app-scoped legacy storage keys", () => {
    expect(LEGACY_THEME_STORAGE_KEYS).toEqual({
      name: "media_lab_site_theme_name",
      mode: "media_lab_site_theme_mode"
    });
  });

  it("saves the theme in the shared cookies and migrates the legacy theme", () => {
    const cookieSetter = vi.spyOn(document, "cookie", "set").mockImplementation(() => {});
    vi.spyOn(document, "cookie", "get").mockReturnValue("");
    localStorage.setItem("media_lab_site_theme_name", "sakura");

    expect(loadTheme()).toEqual({ name: "sakura", mode: "auto" });
    saveTheme("mint", "dark");

    expect(cookieSetter.mock.calls.map(([cookie]) => cookie)).toEqual([
      "sekai_theme_name=sakura; Path=/; Max-Age=31536000; SameSite=Lax",
      "sekai_theme_name=mint; Path=/; Max-Age=31536000; SameSite=Lax",
      "sekai_theme_mode=dark; Path=/; Max-Age=31536000; SameSite=Lax"
    ]);
    expect(localStorage.getItem("media_lab_site_theme_name")).toBe("sakura");
  });

  it("normalizes supported values and falls back for invalid values", () => {
    expect(normalizeThemeMode("dark")).toBe("dark");
    expect(normalizeThemeMode("unexpected")).toBe("auto");
    expect(normalizeThemeMode(null)).toBe("auto");
    expect(normalizeThemeName("mint")).toBe("mint");
    expect(normalizeThemeName("unexpected")).toBe("default");
    expect(normalizeThemeName(null)).toBe("default");
  });

  it("resolves auto and applies the palette and dark class", () => {
    const classes = new Set<string>();
    const element = {
      dataset: {} as DOMStringMap,
      classList: {
        toggle: (name: string, enabled: boolean) =>
          enabled ? classes.add(name) : classes.delete(name)
      },
      setAttribute: vi.fn()
    } as unknown as HTMLElement;

    expect(resolveThemeMode("auto", "dark")).toBe("dark");
    expect(resolveThemeMode("light", "dark")).toBe("light");
    expect(applyDocumentTheme(element, "sakura", "auto", "dark")).toBe("dark");
    expect(element.dataset.theme).toBe("sakura");
    expect(classes.has("dark")).toBe(true);
    expect(element.setAttribute).not.toHaveBeenCalled();
  });
});
