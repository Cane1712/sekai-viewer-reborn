// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readLlmTranslationSettings } from "#classic/story/llm-settings.js";

vi.mock("#classic/i18n/text.svelte.js", () => ({
  getClassicText: () => ({ t: (key: string) => key })
}));

import LlmSettingsPanel from "./LlmSettingsPanel.svelte";

describe("LLM settings panel", () => {
  beforeEach(() => {
    localStorage.setItem("settings", JSON.stringify({ enableLlmTranslation: true }));
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it("saves what is typed in the multi-line additional prompt", async () => {
    const onchange = vi.fn();
    render(LlmSettingsPanel, { onchange });
    const field = await screen.findByLabelText("settings.llm.additionalSystemPrompt");
    expect(field.tagName).toBe("TEXTAREA");

    await fireEvent.input(field, { target: { value: "Keep honorifics.\nUse British spelling." } });

    const saved = "Keep honorifics.\nUse British spelling.";
    expect(readLlmTranslationSettings().additionalSystemPrompt).toBe(saved);
    expect(onchange).toHaveBeenLastCalledWith(
      expect.objectContaining({ additionalSystemPrompt: saved })
    );
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("tells the visitor when the browser refuses to save", async () => {
    render(LlmSettingsPanel);
    const field = await screen.findByLabelText("settings.llm.targetLanguage");
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("full", "QuotaExceededError");
    });

    await fireEvent.input(field, { target: { value: "de" } });

    expect(screen.getByRole("alert").textContent).toContain("storyReader.classic.llm.saveFailed");
  });
});
