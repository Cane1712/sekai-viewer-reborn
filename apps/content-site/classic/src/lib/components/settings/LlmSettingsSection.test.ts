import { cleanup, fireEvent, render, screen } from "@testing-library/svelte";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  defaultLlmSettings,
  readLlmSettings,
  writeLlmSettings
} from "#classic/settings/llm-settings.js";
import LlmSettingsSection from "./LlmSettingsSection.svelte";

const t = (key: string): string => key;

beforeEach(() => {
  localStorage.clear();
  writeLlmSettings({ ...defaultLlmSettings(), enableLlmTranslation: true });
});

afterEach(() => {
  cleanup();
  localStorage.clear();
});

describe("LlmSettingsSection", () => {
  it("saves what is typed into the multi-line additional prompt", async () => {
    render(LlmSettingsSection, { t, region: "en" });
    const prompt = await screen.findByLabelText("settings.llm.additionalSystemPrompt");
    expect(prompt.tagName).toBe("TEXTAREA");

    await fireEvent.input(prompt, { target: { value: "Keep honorifics.\nUse British spelling." } });

    expect(readLlmSettings().additionalSystemPrompt).toBe(
      "Keep honorifics.\nUse British spelling."
    );
  });
});
