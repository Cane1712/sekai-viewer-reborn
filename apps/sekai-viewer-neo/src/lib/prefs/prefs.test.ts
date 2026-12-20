// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import {
  ACCENT_STORAGE_KEY,
  changedPrefCount,
  defaultPrefs,
  MOTION_STORAGE_KEY,
  PLAYED_REGIONS_STORAGE_KEY,
  playedRegionsFor,
  shouldAskToAdd,
  readPrefs,
  resolveDark,
  savePref,
  settingStorageKeys,
  timeZoneFor,
  togglePlayedRegion,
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
    savePref("declinedRegions", ["jp", "tw"], "");
    savePref("playedRegions", ["en", "kr"], "");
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
      playedRegions: ["en", "kr"],
      declinedRegions: ["jp", "tw"],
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
    // Your servers is not a setting Restore defaults puts back.
    expect(changedPrefCount({ ...changed, playedRegions: ["jp", "en"] })).toBe(4);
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

  it("keeps the servers played under neo_played_regions, or nothing when back to unset", () => {
    expect(PLAYED_REGIONS_STORAGE_KEY).toBe("neo_played_regions");
    expect(settingStorageKeys).toContain("neo_played_regions");
    savePref("playedRegions", ["kr", "jp"], "");
    expect(localStorage.getItem("neo_played_regions")).toBe('["kr","jp"]');
    // Read back in the order of the servers, not the stored one.
    expect(readPrefs().playedRegions).toEqual(["jp", "kr"]);
    savePref("playedRegions", null, "");
    expect(localStorage.getItem("neo_played_regions")).toBeNull();
    localStorage.setItem("neo_played_regions", '["mars"]');
    expect(readPrefs().playedRegions).toBeNull();
    localStorage.setItem("neo_played_regions", "{broken");
    expect(readPrefs().playedRegions).toBeNull();
  });

  it("plays the chosen server until the visitor picks servers", () => {
    expect(playedRegionsFor({ region: "tw", playedRegions: null })).toEqual(["tw"]);
    expect(playedRegionsFor({ region: "tw", playedRegions: ["jp", "en"] })).toEqual(["jp", "en"]);
  });

  it("toggles a played server in the order of the servers, and one always stays", () => {
    expect(togglePlayedRegion(["jp"], "en")).toEqual(["jp", "en"]);
    expect(togglePlayedRegion(["en"], "jp")).toEqual(["jp", "en"]);
    expect(togglePlayedRegion(["jp", "en"], "jp")).toEqual(["en"]);
    expect(togglePlayedRegion(["jp"], "jp")).toEqual(["jp"]);
  });

  it("resolves auto from the system", () => {
    expect(resolveDark("auto", true)).toBe(true);
    expect(resolveDark("light", true)).toBe(false);
  });
});

describe("shouldAskToAdd", () => {
  it("asks for a server outside Your servers that was not declined", () => {
    expect(shouldAskToAdd({ playedRegions: ["jp"], declinedRegions: [] }, "tw")).toBe(true);
    expect(shouldAskToAdd({ playedRegions: ["jp", "tw"], declinedRegions: [] }, "tw")).toBe(false);
    expect(shouldAskToAdd({ playedRegions: ["jp"], declinedRegions: ["tw"] }, "tw")).toBe(false);
  });

  it("never asks before the first visit has saved Your servers", () => {
    expect(shouldAskToAdd({ playedRegions: null, declinedRegions: [] }, "tw")).toBe(false);
  });
});
