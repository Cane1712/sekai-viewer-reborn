// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ACCENT_STORAGE_KEY,
  MOTION_STORAGE_KEY,
  THEME_CSS_STORAGE_KEY,
  THEME_STORAGE_KEY,
  SETTINGS_STAMP_STORAGE_KEY,
  UNRELEASED_COOKIE_NAME,
  defaultPrefs,
  syncedPrefKeys,
  syncedSettingStorageKeys
} from "./prefs.js";
import { levelFx } from "#lib/motion/fx.js";
import { autoAccent, chromeColor, derivePalette, paletteCss, seedOf } from "#lib/theme/palette.js";

type Media = { dark: boolean; reduce: boolean };
const media: Media = { dark: false, reduce: false };

const fresh = async () => {
  vi.resetModules();
  vi.stubGlobal("matchMedia", (query: string) => ({
    media: query,
    get matches() {
      return query.includes("dark") ? media.dark : media.reduce;
    },
    addEventListener: () => {},
    removeEventListener: () => {}
  }));
  return (await import("./prefs.svelte.js")).prefs;
};

const clearCookies = (): void => {
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; Path=/; Max-Age=0`;
  }
};

const customTheme = { kind: "custom", hex: "#2266cc" } as const;
const customCss = paletteCss(derivePalette(seedOf(customTheme)));

beforeEach(() => {
  media.dark = false;
  media.reduce = false;
  document.head.innerHTML = "";
  document.documentElement.className = "";
  document.documentElement.removeAttribute("style");
  for (const name of Object.keys(document.documentElement.dataset)) {
    delete document.documentElement.dataset[name];
  }
});
afterEach(() => {
  clearCookies();
  localStorage.clear();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("loading and saving", () => {
  it("starts on the defaults until load reads the saved settings", async () => {
    localStorage.setItem("neo_speed", "fast");
    const prefs = await fresh();
    expect(prefs.loaded).toBe(false);
    expect(prefs.current).toEqual(defaultPrefs);
    expect(prefs.changed).toBe(0);
    prefs.load();
    expect(prefs.loaded).toBe(true);
    expect(prefs.current.speed).toBe("fast");
    expect(prefs.scale).toBeCloseTo(2 / 3);
    expect(prefs.changed).toBe(1);
  });

  it("saves a change where it belongs and does nothing for the same value", async () => {
    const prefs = await fresh();
    prefs.set("accent", "coral");
    expect(prefs.current.accent).toBe("coral");
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBe("coral");
    expect(prefs.accent).toBe("coral");
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    prefs.set("accent", "coral");
    expect(setItem).not.toHaveBeenCalled();
    prefs.set("showUnreleased", true);
    expect(document.cookie).toContain(`${UNRELEASED_COOKIE_NAME}=on`);
  });

  it("follows the theme color for the Auto accent", async () => {
    const prefs = await fresh();
    expect(prefs.accent).toBe(autoAccent(seedOf(defaultPrefs.theme)));
    prefs.set("theme", customTheme);
    expect(prefs.seed).toBe("#2266cc");
    expect(prefs.palette).toEqual(derivePalette("#2266cc"));
    expect(prefs.accent).toBe(autoAccent("#2266cc"));
  });

  it("puts every setting back to its default and clears what was stored", async () => {
    const prefs = await fresh();
    prefs.set("speed", "slow");
    prefs.set("motion", "subtle");
    prefs.set("reminders", { ...defaultPrefs.reminders, live: true });
    prefs.set("region", "en");
    prefs.set("playedRegions", ["jp", "en"]);
    expect(prefs.changed).toBe(4);
    prefs.reset();
    expect(prefs.current).toEqual({ ...defaultPrefs, playedRegions: ["jp", "en"] });
    expect(prefs.changed).toBe(0);
    expect(localStorage.getItem(MOTION_STORAGE_KEY)).toBeNull();
    expect(localStorage.getItem("neo_speed")).toBe("normal");
    // The defaults are copies, so changing the settings later cannot change them.
    prefs.set("customFx", { ...prefs.current.customFx, hits: false });
    expect(defaultPrefs.customFx.hits).toBe(levelFx.standard.hits);
  });
});

describe("settings that follow the account", () => {
  it("stamps a synced setting's change and tells the listeners; others stay quiet", async () => {
    const prefs = await fresh();
    vi.spyOn(Date, "now").mockReturnValue(4321);
    const listener = vi.fn();
    const stop = prefs.onSyncedChange(listener);
    prefs.set("accent", "coral");
    expect(localStorage.getItem(SETTINGS_STAMP_STORAGE_KEY)).toBeNull();
    expect(listener).not.toHaveBeenCalled();
    prefs.set("clock", "24h");
    expect(localStorage.getItem(SETTINGS_STAMP_STORAGE_KEY)).toBe("4321");
    expect(listener).toHaveBeenCalledTimes(1);
    stop();
    prefs.syncedChanged(99);
    expect(localStorage.getItem(SETTINGS_STAMP_STORAGE_KEY)).toBe("99");
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it("names a storage key for every synced setting", () => {
    expect(syncedSettingStorageKeys).toHaveLength(syncedPrefKeys.length);
    expect(new Set(syncedSettingStorageKeys).size).toBe(syncedPrefKeys.length);
  });
});

describe("what the settings resolve to", () => {
  it("dark follows the mode, or the system on Auto", async () => {
    media.dark = true;
    const prefs = await fresh();
    expect(prefs.dark).toBe(true);
    prefs.set("themeMode", "light");
    expect(prefs.dark).toBe(false);
    prefs.set("themeMode", "dark");
    expect(prefs.dark).toBe(true);
  });

  it("motion follows the level, or the system's reduced-motion on Auto", async () => {
    media.reduce = true;
    const prefs = await fresh();
    expect(prefs.level).toBe("off");
    expect(prefs.reducedMotion).toBe(true);
    expect(prefs.fx).toEqual(levelFx.off);
    prefs.set("motion", "standard");
    expect(prefs.level).toBe("standard");
    expect(prefs.reducedMotion).toBe(false);
    expect(prefs.fx).toEqual(levelFx.standard);
  });

  it("Custom starts from the effects in use, and each effect can be switched", async () => {
    const prefs = await fresh();
    prefs.set("motion", "subtle");
    prefs.setLevel("custom");
    expect(prefs.current.motion).toBe("custom");
    expect(prefs.current.customFx).toEqual(levelFx.subtle);
    prefs.setFx("hits", true);
    expect(prefs.current.customFx.hits).toBe(true);
    expect(prefs.fx.hits).toBe(true);
    expect(prefs.fx.notes).toBe(false);
    expect(JSON.parse(localStorage.getItem("neo_fx") ?? "null")).toMatchObject({ hits: true });
    // Already Custom: the chosen effects stay.
    prefs.setLevel("custom");
    expect(prefs.fx.hits).toBe(true);
    prefs.setLevel("auto");
    expect(prefs.current.motion).toBe("auto");
    expect(prefs.current.customFx.hits).toBe(true);
  });
});

describe("loading screens", () => {
  it("turns them off from Standard and back on to Standard", async () => {
    const prefs = await fresh();
    prefs.setLevel("standard");
    prefs.setLoadingScreens(false);
    expect(prefs.level).toBe("custom");
    expect(prefs.fx).toEqual({ ...levelFx.standard, intro: "off", page: "fade" });
    expect(prefs.loadingScreens).toBe(false);
    prefs.setLoadingScreens(true);
    expect(prefs.level).toBe("standard");
    expect(prefs.loadingScreens).toBe(true);
  });

  it("keeps a chosen slide when turned off", async () => {
    const prefs = await fresh();
    prefs.setLevel("custom");
    prefs.setFx("page", "slide");
    prefs.setLoadingScreens(false);
    expect(prefs.fx.page).toBe("slide");
    expect(prefs.fx.intro).toBe("off");
  });
});

describe("apply", () => {
  const root = (): HTMLElement => document.documentElement;

  it("mirrors the settings onto the page the first time without animating", async () => {
    media.dark = true;
    const prefs = await fresh();
    const meta = document.createElement("meta");
    meta.setAttribute("name", "theme-color");
    document.head.append(meta);
    prefs.set("speed", "slow");
    prefs.set("accent", "amber");
    prefs.apply(root());
    expect(root().dataset.motion).toBe("full");
    expect(root().dataset.fx).toBe("hits notes spread reveal wordmark scroll layers press live");
    expect(root().dataset.page).toBe("wipe");
    expect(root().dataset.intro).toBe("load");
    expect(root().style.getPropertyValue("--motion-scale")).toBe(String(4 / 3));
    expect(root().classList.contains("dark")).toBe(true);
    expect(root().classList.contains("theme-fading")).toBe(false);
    expect(root().dataset.accent).toBe("amber");
    expect(meta.getAttribute("content")).toBe(chromeColor(prefs.palette, true));
    prefs.set("accent", "rose");
    prefs.apply(root());
    expect(root().dataset.accent).toBeUndefined();
  });

  it("keeps the default theme out of the page and storage", async () => {
    const prefs = await fresh();
    document.head.innerHTML = '<style id="neo-theme">old</style>';
    localStorage.setItem(THEME_CSS_STORAGE_KEY, "old");
    prefs.apply(root());
    expect(document.getElementById("neo-theme")).toBeNull();
    expect(localStorage.getItem(THEME_CSS_STORAGE_KEY)).toBeNull();
  });

  it("writes a chosen theme to the page and storage for the next first paint", async () => {
    const prefs = await fresh();
    prefs.set("theme", customTheme);
    prefs.apply(root());
    expect(document.getElementById("neo-theme")?.textContent).toBe(customCss);
    const stored = JSON.parse(localStorage.getItem(THEME_CSS_STORAGE_KEY) ?? "null") as {
      v: number;
      css: string;
    };
    expect(stored.css).toBe(customCss);
    expect(stored.v).toBeGreaterThan(0);
    // Applied again with nothing changed: the style stays as it is.
    const style = document.getElementById("neo-theme");
    prefs.apply(root());
    expect(document.getElementById("neo-theme")).toBe(style);
  });

  it("takes the css the head script painted as already applied", async () => {
    document.head.innerHTML = `<style id="neo-theme">${customCss}</style>`;
    localStorage.setItem("neo_theme", "#2266cc");
    const prefs = await fresh();
    prefs.load();
    const setItem = vi.spyOn(Storage.prototype, "setItem");
    prefs.apply(root());
    expect(setItem).not.toHaveBeenCalledWith(THEME_CSS_STORAGE_KEY, expect.anything());
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe("#2266cc");
  });

  it("fades a later change of color mode instead of spreading when Spread is off", async () => {
    vi.useFakeTimers();
    const prefs = await fresh();
    prefs.set("motion", "subtle");
    prefs.apply(root());
    prefs.set("themeMode", "dark");
    prefs.apply(root());
    expect(root().classList.contains("dark")).toBe(true);
    expect(root().classList.contains("theme-fading")).toBe(true);
    vi.advanceTimersByTime(240);
    expect(root().classList.contains("theme-fading")).toBe(false);
  });

  it("changes at once when motion is off", async () => {
    const prefs = await fresh();
    prefs.set("motion", "off");
    prefs.apply(root());
    prefs.set("themeMode", "dark");
    prefs.apply(root());
    expect(root().classList.contains("dark")).toBe(true);
    expect(root().classList.contains("theme-fading")).toBe(false);
  });

  it("fades when there are no view transitions, or one is running, or a navigation is", async () => {
    vi.useFakeTimers();
    const prefs = await fresh();
    prefs.apply(root());
    // No startViewTransition in jsdom.
    prefs.set("themeMode", "dark");
    prefs.apply(root());
    expect(root().classList.contains("theme-fading")).toBe(true);
    vi.advanceTimersByTime(240);

    const start = vi.fn((update: () => void) => {
      update();
      return { ready: Promise.resolve(), finished: new Promise<void>(() => {}) };
    });
    Object.defineProperty(document, "startViewTransition", { configurable: true, value: start });
    try {
      // A view transition is still running from the last change.
      prefs.set("themeMode", "light");
      prefs.apply(root());
      expect(start).toHaveBeenCalledTimes(1);
      prefs.set("themeMode", "dark");
      prefs.apply(root());
      expect(start).toHaveBeenCalledTimes(1);
      expect(root().classList.contains("theme-fading")).toBe(true);
      vi.advanceTimersByTime(240);

      // A page navigation in progress.
      const other = await fresh();
      other.apply(root());
      root().dataset.navDir = "forward";
      other.set("themeMode", "dark");
      other.apply(root());
      expect(start).toHaveBeenCalledTimes(1);
      expect(root().classList.contains("theme-fading")).toBe(true);
    } finally {
      Reflect.deleteProperty(document, "startViewTransition");
    }
  });

  it("spreads from where the change was made, and ends the spread when it finishes", async () => {
    const prefs = await fresh();
    prefs.apply(root());
    let finish: () => void = () => {};
    const start = vi.fn((update: () => void) => {
      update();
      return {
        ready: Promise.reject(new Error("skipped")),
        finished: new Promise<void>((resolve) => (finish = resolve))
      };
    });
    Object.defineProperty(document, "startViewTransition", { configurable: true, value: start });
    try {
      prefs.set("themeMode", "dark");
      prefs.apply(root());
      expect(start).toHaveBeenCalledTimes(1);
      expect(root().classList.contains("dark")).toBe(true);
      expect(root().dataset.themeSpread).toBe("");
      expect(root().style.getPropertyValue("--spread-x")).toMatch(/px$/);
      expect(root().style.getPropertyValue("--spread-y")).toMatch(/px$/);
      expect(Number.parseFloat(root().style.getPropertyValue("--spread-r"))).toBeGreaterThanOrEqual(
        0
      );
      finish();
      await vi.waitFor(() => expect(root().dataset.themeSpread).toBeUndefined());
      // Free again: the next change spreads too.
      prefs.set("themeMode", "light");
      prefs.apply(root());
      expect(start).toHaveBeenCalledTimes(2);
    } finally {
      Reflect.deleteProperty(document, "startViewTransition");
    }
  });
});
