import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const settings = vi.hoisted(() => ({
  themeMode: "auto",
  uiLocale: "en",
  preferredRegion: "jp",
  contentDisplay: {
    showSpoilerContent: false,
    mosaickedSpoilerContent: true,
    lowMotionMode: false,
    ongoingFirst: true
  },
  dateTimeFormat: { timeFormat: "auto", dateFormat: "auto" },
  setThemeMode: vi.fn(),
  setUiLocale: vi.fn(async () => {}),
  setPreferredRegion: vi.fn(),
  setContentDisplay: vi.fn(),
  setTimeFormat: vi.fn(),
  setDateFormat: vi.fn()
}));
vi.mock("#classic/settings/classic-settings.svelte.js", () => ({
  getClassicSettings: () => settings
}));
vi.mock("#classic/i18n/text.svelte.js", async () => {
  const runtime = await import("#classic/i18n/runtime.js");
  const t = runtime.createClassicTranslator(runtime.getEnglishMessages("/settings"));
  const text = { locale: "en", t, tf: runtime.createClassicFormatter("en", t) };
  return { getClassicText: () => text };
});

import "#content/lib/icons/mdi.js";
import {
  CONTENT_TRANS_MODE_STORAGE_KEY,
  DEFAULT_CONTENT_TRANS_MODE
} from "#classic/content-translation.js";
import {
  currentContentTransMode,
  resetContentTranslationState
} from "#classic/content-translation.svelte.js";
import { CLASSIC_SETTINGS_STORAGE_KEY } from "#classic/settings/llm-settings.js";
import SettingsPage from "./+page.svelte";

beforeEach(() => {
  localStorage.clear();
  resetContentTranslationState();
});

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const legends = (): (string | undefined)[] =>
  screen
    .getAllByRole("group")
    .filter((group) => group.tagName === "FIELDSET")
    .map((group) => group.querySelector("legend")?.textContent?.trim());

describe("Settings page", () => {
  it("shows classic's groups, the restored ones and Reborn's formats", () => {
    render(SettingsPage);

    expect(screen.getByRole("heading", { level: 1, name: "Settings" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Miscellaneous" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "LLM Settings" })).toBeTruthy();
    expect(legends()).toEqual([
      "Server Region",
      "Language",
      "Brightness Mode",
      "Game Content Display Mode",
      "Time format",
      "Date format",
      "Spoiler Content",
      "Spoiler Mosaicked",
      "Low Motion Mode",
      "Ongoing First",
      "List mode",
      "Guide",
      "Enable LLM"
    ]);
    expect((screen.getByRole("radio", { name: "Japanese" }) as HTMLInputElement).checked).toBe(
      true
    );
    expect((screen.getByRole("radio", { name: "Show Both" }) as HTMLInputElement).checked).toBe(
      DEFAULT_CONTENT_TRANS_MODE === "both"
    );
    expect((screen.getByRole("radio", { name: "24-hour" }) as HTMLInputElement).checked).toBe(
      false
    );
  });

  it("writes every change through the shared settings", async () => {
    render(SettingsPage);

    await fireEvent.click(screen.getByRole("radio", { name: "English (Global)" }));
    expect(settings.setPreferredRegion).toHaveBeenCalledWith("en");

    await fireEvent.click(screen.getByRole("radio", { name: "Dark" }));
    expect(settings.setThemeMode).toHaveBeenCalledWith("dark");

    await fireEvent.click(screen.getByRole("radio", { name: "24-hour" }));
    expect(settings.setTimeFormat).toHaveBeenCalledWith("24");

    const [showSpoilers] = screen.getAllByRole("switch");
    await fireEvent.click(showSpoilers!);
    expect(settings.setContentDisplay).toHaveBeenCalledWith({ showSpoilerContent: true });
  });

  it("keeps the content translation mode in this browser", async () => {
    render(SettingsPage);

    await fireEvent.click(screen.getByRole("radio", { name: "Original" }));
    expect(localStorage.getItem(CONTENT_TRANS_MODE_STORAGE_KEY)).toBe("original");
    expect(currentContentTransMode()).toBe("original");
    expect((screen.getByRole("radio", { name: "Original" }) as HTMLInputElement).checked).toBe(
      true
    );
  });

  it("saves the LLM settings under classic's key, the key only in this browser", async () => {
    render(SettingsPage);

    const enable = screen.getByRole("switch", { name: /Enable LLM to translate/ });
    await fireEvent.click(enable);
    const apiKey = await screen.findByLabelText("API Key");
    await fireEvent.input(apiKey, { target: { value: "test-key" } });

    const saved = JSON.parse(localStorage.getItem(CLASSIC_SETTINGS_STORAGE_KEY) ?? "{}");
    expect(saved.enableLlmTranslation).toBe(true);
    expect(saved.llmConfigs["openai-compatible"].apiKey).toBe("test-key");
  });
});
