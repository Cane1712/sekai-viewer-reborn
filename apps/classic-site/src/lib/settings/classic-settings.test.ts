import { render } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ClassicSettings,
  CONTENT_DISPLAY_STORAGE_KEY,
  readContentDisplaySettings,
  readSavedRegion,
  resolveThemeMode
} from "./classic-settings.svelte.js";
import SettingsHarness from "./SettingsHarness.test-helper.svelte";

const denied = (): never => {
  throw new DOMException("blocked", "SecurityError");
};

describe("ClassicSettings where the browser denies storage", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  let stop: (() => void) | undefined;

  beforeEach(() => {
    vi.stubGlobal(
      "matchMedia",
      vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() }))
    );
    document.cookie = "sekai_preferred_region=en; path=/";
  });

  afterEach(() => {
    stop?.();
    vi.unstubAllGlobals();
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else Reflect.deleteProperty(globalThis, "localStorage");
    document.cookie = "sekai_preferred_region=; path=/; max-age=0";
  });

  const init = (): ClassicSettings => {
    const settings = new ClassicSettings({ onUiLocaleChange: async () => undefined });
    stop = settings.init();
    return settings;
  };

  it("keeps the region cookie when reaching localStorage throws", () => {
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get: denied });
    const settings = init();
    expect(settings.preferredRegion).toBe("en");
    expect(settings.contentDisplay.showSpoilerContent).toBe(false);
  });

  it("keeps the region cookie when the storage methods throw", () => {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      value: { getItem: denied, setItem: denied, removeItem: denied }
    });
    expect(init().preferredRegion).toBe("en");
  });
});

type MediaListener = () => void;

/** A `matchMedia` whose answers the test sets, and whose change listeners it can fire. */
const createMedia = (initial: Record<string, boolean> = {}) => {
  const answers = { ...initial };
  const listeners = new Set<MediaListener>();
  const matchMedia = vi.fn((query: string) => ({
    matches: answers[query] ?? false,
    addEventListener: (_type: string, listener: MediaListener) => listeners.add(listener),
    removeEventListener: (_type: string, listener: MediaListener) => listeners.delete(listener)
  }));
  return {
    matchMedia,
    listeners,
    set: (query: string, value: boolean) => {
      answers[query] = value;
    },
    fire: () => {
      for (const listener of listeners) listener();
    }
  };
};

const DARK = "(prefers-color-scheme: dark)";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const clearCookies = (): void => {
  for (const entry of document.cookie.split(";")) {
    const name = entry.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; path=/; max-age=0`;
  }
};

const cookieValue = (name: string): string | undefined =>
  document.cookie
    .split(";")
    .map((entry) => entry.trim().split("="))
    .find(([key]) => key === name)?.[1];

describe("readContentDisplaySettings", () => {
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("matchMedia", createMedia().matchMedia);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("returns the defaults when nothing is saved", () => {
    expect(readContentDisplaySettings()).toEqual({
      showSpoilerContent: false,
      mosaickedSpoilerContent: true,
      lowMotionMode: false,
      ongoingFirst: true
    });
  });

  it("defaults low motion to the system's reduced-motion preference", () => {
    vi.stubGlobal("matchMedia", createMedia({ [REDUCED_MOTION]: true }).matchMedia);
    expect(readContentDisplaySettings().lowMotionMode).toBe(true);
  });

  it("defaults low motion to off where the browser has no matchMedia", () => {
    vi.stubGlobal("matchMedia", undefined);
    expect(readContentDisplaySettings().lowMotionMode).toBe(false);
  });

  it("reads every saved value", () => {
    localStorage.setItem(
      CONTENT_DISPLAY_STORAGE_KEY,
      JSON.stringify({
        showSpoilerContent: true,
        mosaickedSpoilerContent: false,
        lowMotionMode: true,
        ongoingFirst: false
      })
    );
    expect(readContentDisplaySettings()).toEqual({
      showSpoilerContent: true,
      mosaickedSpoilerContent: false,
      lowMotionMode: true,
      ongoingFirst: false
    });
  });

  it("uses the default for each value of the wrong type", () => {
    localStorage.setItem(
      CONTENT_DISPLAY_STORAGE_KEY,
      JSON.stringify({
        showSpoilerContent: "yes",
        mosaickedSpoilerContent: 0,
        lowMotionMode: "on",
        ongoingFirst: null
      })
    );
    expect(readContentDisplaySettings()).toEqual({
      showSpoilerContent: false,
      mosaickedSpoilerContent: true,
      lowMotionMode: false,
      ongoingFirst: true
    });
  });

  it("returns the defaults for a value that is not JSON", () => {
    localStorage.setItem(CONTENT_DISPLAY_STORAGE_KEY, "{not json");
    expect(readContentDisplaySettings().mosaickedSpoilerContent).toBe(true);
  });
});

describe("resolveThemeMode", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("follows the system colour scheme in auto mode", () => {
    const media = createMedia({ [DARK]: true });
    vi.stubGlobal("matchMedia", media.matchMedia);
    expect(resolveThemeMode("auto")).toBe("dark");
    media.set(DARK, false);
    expect(resolveThemeMode("auto")).toBe("light");
  });

  it("keeps a chosen mode whatever the system prefers", () => {
    vi.stubGlobal("matchMedia", createMedia({ [DARK]: true }).matchMedia);
    expect(resolveThemeMode("light")).toBe("light");
    expect(resolveThemeMode("dark")).toBe("dark");
  });
});

describe("readSavedRegion", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");

  afterEach(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    clearCookies();
  });

  it("falls back to the default region without storage or a region cookie", () => {
    clearCookies();
    Object.defineProperty(globalThis, "localStorage", { configurable: true, get: denied });
    expect(readSavedRegion()).toBe("jp");
  });
});

describe("ClassicSettings", () => {
  let media: ReturnType<typeof createMedia>;
  let stop: (() => void) | undefined;
  const root = document.documentElement;

  beforeEach(() => {
    localStorage.clear();
    clearCookies();
    media = createMedia();
    vi.stubGlobal("matchMedia", media.matchMedia);
  });

  afterEach(() => {
    stop?.();
    stop = undefined;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    localStorage.clear();
    clearCookies();
    root.classList.remove("dark");
    root.removeAttribute("data-low-motion");
  });

  const create = (onUiLocaleChange = vi.fn(async () => undefined)): ClassicSettings =>
    new ClassicSettings({ onUiLocaleChange });

  const init = (settings = create()): ClassicSettings => {
    stop = settings.init();
    return settings;
  };

  describe("init", () => {
    it("applies the saved theme mode to the page", () => {
      document.cookie = "sekai_theme_mode=dark; path=/";
      const settings = init();
      expect(settings.themeMode).toBe("dark");
      expect(settings.resolvedTheme).toBe("dark");
      expect(root.classList.contains("dark")).toBe(true);
    });

    it("resolves auto mode from the system colour scheme", () => {
      media.set(DARK, true);
      const settings = init();
      expect(settings.themeMode).toBe("auto");
      expect(settings.resolvedTheme).toBe("dark");
    });

    it("reads the saved region, content display and date and time formats", () => {
      localStorage.setItem("content_site_preferred_region", "tw");
      localStorage.setItem(
        CONTENT_DISPLAY_STORAGE_KEY,
        JSON.stringify({ showSpoilerContent: true, lowMotionMode: true })
      );
      document.cookie = "sekai_time_format=24; path=/";
      document.cookie = "sekai_date_format=dmy; path=/";
      const settings = init();
      expect(settings.preferredRegion).toBe("tw");
      expect(settings.contentDisplay.showSpoilerContent).toBe(true);
      expect(root.hasAttribute("data-low-motion")).toBe(true);
      expect(settings.dateTimeFormat).toEqual({ timeFormat: "24", dateFormat: "dmy" });
    });

    it("follows the system colour scheme while in auto mode", () => {
      const settings = init();
      expect(settings.resolvedTheme).toBe("light");
      media.set(DARK, true);
      media.fire();
      expect(settings.resolvedTheme).toBe("dark");
      expect(root.classList.contains("dark")).toBe(true);
    });

    it("ignores system colour scheme changes for a chosen mode", () => {
      const settings = init();
      settings.setThemeMode("light");
      media.set(DARK, true);
      media.fire();
      expect(settings.resolvedTheme).toBe("light");
    });

    it("follows a region chosen elsewhere in the tab", () => {
      const settings = init();
      window.dispatchEvent(
        new CustomEvent("content-site-preferred-region-change", { detail: "kr" })
      );
      expect(settings.preferredRegion).toBe("kr");
      window.dispatchEvent(
        new CustomEvent("content-site-preferred-region-change", { detail: "nowhere" })
      );
      expect(settings.preferredRegion).toBe("jp");
    });

    it("follows a region saved in another tab and ignores other keys", () => {
      const settings = init();
      window.dispatchEvent(
        new StorageEvent("storage", { key: "content_site_preferred_region", newValue: "cn" })
      );
      expect(settings.preferredRegion).toBe("cn");
      window.dispatchEvent(new StorageEvent("storage", { key: "other", newValue: "en" }));
      expect(settings.preferredRegion).toBe("cn");
    });

    it("stops following changes after cleanup", () => {
      const settings = init();
      stop?.();
      stop = undefined;
      expect(media.listeners.size).toBe(0);
      window.dispatchEvent(
        new CustomEvent("content-site-preferred-region-change", { detail: "kr" })
      );
      window.dispatchEvent(
        new StorageEvent("storage", { key: "content_site_preferred_region", newValue: "cn" })
      );
      expect(settings.preferredRegion).toBe("jp");
    });
  });

  it("saves a chosen theme mode and applies it", () => {
    const settings = init();
    settings.setThemeMode("dark");
    expect(settings.resolvedTheme).toBe("dark");
    expect(root.classList.contains("dark")).toBe(true);
    expect(cookieValue("sekai_theme_mode")).toBe("dark");
  });

  describe("setUiLocale", () => {
    it("saves the language and activates it", async () => {
      const onUiLocaleChange = vi.fn(async () => undefined);
      const settings = create(onUiLocaleChange);
      await settings.setUiLocale("ja-JP");
      expect(cookieValue("sekai_ui_locale")).toBe("ja-JP");
      expect(onUiLocaleChange).toHaveBeenCalledWith("ja-JP");
    });

    it("does nothing for the language already shown", async () => {
      const onUiLocaleChange = vi.fn(async () => undefined);
      const settings = create(onUiLocaleChange);
      await settings.setUiLocale(settings.uiLocale);
      expect(onUiLocaleChange).not.toHaveBeenCalled();
      expect(cookieValue("sekai_ui_locale")).toBeUndefined();
    });

    it("logs a failed switch and keeps the page usable", async () => {
      const failure = new Error("offline");
      const log = vi.spyOn(console, "error").mockImplementation(() => undefined);
      const settings = create(vi.fn(async () => Promise.reject(failure)));
      await expect(settings.setUiLocale("ja-JP")).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledWith("classic: failed to switch the interface language", failure);
    });
  });

  describe("setPreferredRegion", () => {
    it("saves the region and tells the tab", () => {
      const settings = create();
      const heard = vi.fn();
      window.addEventListener("content-site-preferred-region-change", heard);
      settings.setPreferredRegion("en");
      window.removeEventListener("content-site-preferred-region-change", heard);
      expect(settings.preferredRegion).toBe("en");
      expect(cookieValue("sekai_preferred_region")).toBe("en");
      expect(heard).toHaveBeenCalledOnce();
    });

    it("keeps the region for this tab when saving it fails", () => {
      const settings = create();
      vi.spyOn(window, "dispatchEvent").mockImplementation(() => {
        throw new Error("blocked");
      });
      settings.setPreferredRegion("kr");
      expect(settings.preferredRegion).toBe("kr");
    });
  });

  it("saves the time and date formats", () => {
    const settings = create();
    settings.setTimeFormat("12");
    settings.setDateFormat("ymd");
    expect(settings.dateTimeFormat).toEqual({ timeFormat: "12", dateFormat: "ymd" });
    expect(cookieValue("sekai_time_format")).toBe("12");
    expect(cookieValue("sekai_date_format")).toBe("ymd");
  });

  describe("setContentDisplay", () => {
    it("saves the patched settings", () => {
      const settings = create();
      settings.setContentDisplay({ showSpoilerContent: true });
      expect(settings.contentDisplay.showSpoilerContent).toBe(true);
      expect(JSON.parse(localStorage.getItem(CONTENT_DISPLAY_STORAGE_KEY) ?? "{}")).toEqual({
        showSpoilerContent: true,
        mosaickedSpoilerContent: true,
        lowMotionMode: false,
        ongoingFirst: true
      });
    });

    it("applies low motion to the page only when the patch changes it", () => {
      const settings = create();
      root.setAttribute("data-low-motion", "");
      settings.setContentDisplay({ ongoingFirst: false });
      expect(root.hasAttribute("data-low-motion")).toBe(true);
      settings.setContentDisplay({ lowMotionMode: false });
      expect(root.hasAttribute("data-low-motion")).toBe(false);
      settings.setContentDisplay({ lowMotionMode: true });
      expect(root.hasAttribute("data-low-motion")).toBe(true);
    });

    it("keeps the change for this page when storage is unavailable", () => {
      const settings = create();
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(denied);
      settings.setContentDisplay({ showSpoilerContent: true });
      expect(settings.contentDisplay.showSpoilerContent).toBe(true);
    });
  });
});

describe("setClassicSettings", () => {
  it("provides the settings, and their parts Reborn components read", () => {
    const settings = new ClassicSettings({ onUiLocaleChange: async () => undefined });
    const onProvided = vi.fn();
    render(SettingsHarness, { settings, onProvided });
    expect(onProvided).toHaveBeenCalledOnce();
    const seen = onProvided.mock.calls[0]![0] as Record<string, unknown>;
    expect(seen.returned).toBe(settings);
    expect(seen.classic).toBe(settings);
    expect(seen.contentDisplay).toBe(settings.contentDisplay);
    expect(seen.dateTimeFormat).toBe(settings.dateTimeFormat);
  });
});
