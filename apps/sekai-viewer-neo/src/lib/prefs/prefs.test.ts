// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  ACCENT_STORAGE_KEY,
  changedPrefCount,
  defaultPrefs,
  MOTION_STORAGE_KEY,
  readPrefs,
  resolveDark,
  savePref,
  timeZoneFor,
  type Prefs
} from "./prefs.js";

const clearCookies = (): void => {
  for (const part of document.cookie.split(";")) {
    const name = part.split("=")[0]?.trim();
    if (name) document.cookie = `${name}=; Path=/; Max-Age=0`;
  }
};

afterEach(() => {
  clearCookies();
  localStorage.clear();
});

describe("prefs", () => {
  it("falls back to the defaults", () => {
    expect(readPrefs()).toEqual(defaultPrefs);
  });

  it("round-trips every setting", () => {
    savePref("themeMode", "dark", "");
    savePref("region", "tw", "");
    savePref("motion", "custom", "");
    savePref("customFx", { ...defaultPrefs.customFx, notes: false, page: "slide" }, "");
    savePref("speed", "fast", "");
    savePref("theme", { kind: "custom", hex: "#123456" }, "");
    savePref("accent", "amber", "");
    savePref("shortcuts", false, "");
    savePref("showUnreleased", true, "");
    savePref("reminderRegions", ["jp", "tw"], "");
    savePref("timeZone", "server", "");
    savePref("dateFormat", "dmy", "");
    savePref("clock", "24h", "");
    savePref("storyFontSize", "l", "");
    savePref(
      "reminders",
      { eventStart: false, eventEnd: false, birthday: true, oshiCard: true, live: false },
      ""
    );
    expect(readPrefs()).toEqual({
      themeMode: "dark",
      region: "tw",
      theme: { kind: "custom", hex: "#123456" },
      motion: "custom",
      customFx: { ...defaultPrefs.customFx, notes: false, page: "slide" },
      speed: "fast",
      accent: "amber",
      shortcuts: false,
      showUnreleased: true,
      reminderRegions: ["jp", "tw"],
      timeZone: "server",
      dateFormat: "dmy",
      clock: "24h",
      storyFontSize: "l",
      reminders: { eventStart: false, eventEnd: false, birthday: true, oshiCard: true, live: false }
    });
  });

  it("ignores values it does not know", () => {
    document.cookie = "sekai_theme_mode=sepia; Path=/";
    localStorage.setItem(MOTION_STORAGE_KEY, "fast");
    localStorage.setItem("neo_speed", "warp");
    localStorage.setItem("neo_theme", "99");
    localStorage.setItem(ACCENT_STORAGE_KEY, "teal");
    localStorage.setItem("neo_time_zone", "mars");
    localStorage.setItem("neo_story_font", "xl");
    localStorage.setItem("neo_reminders", "{broken");
    expect(readPrefs()).toEqual(defaultPrefs);
    localStorage.setItem("neo_reminders", JSON.stringify({ live: true, eventEnd: "yes" }));
    expect(readPrefs().reminders).toEqual({ ...defaultPrefs.reminders, live: true });
  });

  it("forgets the accent when set back to Auto", () => {
    savePref("accent", "coral", "");
    savePref("accent", "auto", "");
    expect(localStorage.getItem(ACCENT_STORAGE_KEY)).toBeNull();
  });

  it("forgets the motion level when set back to the system's", () => {
    savePref("motion", "subtle", "");
    savePref("motion", "auto", "");
    expect(localStorage.getItem(MOTION_STORAGE_KEY)).toBeNull();
  });

  it("stores only settings that differ from the defaults", () => {
    savePref("showUnreleased", true, "");
    expect(document.cookie).toContain("neo_unreleased=on");
    savePref("showUnreleased", false, "");
    expect(document.cookie).not.toContain("neo_unreleased");
    savePref("timeZone", "local", "");
    savePref("storyFontSize", "m", "");
    expect(localStorage.length).toBe(0);
  });

  it("counts the settings that differ from the defaults", () => {
    expect(changedPrefCount(defaultPrefs as Prefs)).toBe(0);
    const changed: Prefs = {
      ...defaultPrefs,
      region: "tw",
      showUnreleased: true,
      reminders: { ...defaultPrefs.reminders, oshiCard: true, live: true },
      // Custom effects count only while the level is Custom.
      customFx: { ...defaultPrefs.customFx, notes: false }
    };
    expect(changedPrefCount(changed)).toBe(4);
    expect(changedPrefCount({ ...changed, motion: "custom" })).toBe(6);
  });

  it("restores the defaults by saving them: nothing stays stored", () => {
    savePref("themeMode", "dark", "");
    savePref("region", "tw", "");
    savePref("accent", "amber", "");
    savePref("showUnreleased", true, "");
    savePref("reminders", { ...defaultPrefs.reminders, live: true }, "");
    for (const key of Object.keys(defaultPrefs) as (keyof Prefs)[]) {
      savePref(key, defaultPrefs[key], "");
    }
    expect(readPrefs()).toEqual(defaultPrefs);
    expect(localStorage.getItem("neo_reminders")).toBeNull();
    expect(document.cookie).not.toContain("neo_unreleased");
  });

  it("shows times in the visitor's zone or the server's", () => {
    expect(timeZoneFor({ timeZone: "local", region: "kr" })).toBeUndefined();
    expect(timeZoneFor({ timeZone: "server", region: "jp" })).toBe("Asia/Tokyo");
    expect(timeZoneFor({ timeZone: "server", region: "en" })).toBe("America/Los_Angeles");
  });

  it("resolves auto from the system", () => {
    expect(resolveDark("auto", true)).toBe(true);
    expect(resolveDark("light", true)).toBe(false);
  });
});
