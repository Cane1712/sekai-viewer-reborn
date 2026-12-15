import { afterEach, describe, expect, it } from "vitest";
import {
  CLASSIC_SETTINGS_STORAGE_KEY,
  defaultLlmSettings,
  parseLlmSettings,
  readLlmSettings,
  writeLlmSettings
} from "./llm-settings.js";

const memoryStorage = (initial: Record<string, string> = {}): Storage => {
  const map = new Map(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key) => map.get(key) ?? null,
    key: (index) => [...map.keys()][index] ?? null,
    removeItem: (key) => void map.delete(key),
    setItem: (key, value) => void map.set(key, String(value))
  };
};

describe("llm settings", () => {
  it("uses classic's defaults", () => {
    const settings = defaultLlmSettings();
    expect(settings.enableLlmTranslation).toBe(false);
    expect(settings.targetLanguage).toBe("en");
    expect(settings.showOriginalText).toBe(true);
    expect(settings.graphRAGSimilarityThreshold).toBe(0.85);
    expect(settings.graphRAGEmbeddingModel).toBe("Supabase/gte-small");
  });

  it("reads classic's snapshot, mapping the old google provider", () => {
    const settings = parseLlmSettings({
      enableLlmTranslation: true,
      llmTranslationProvider: "google",
      llmConfigs: { gemini: { model: "m", apiKey: "k", endpoint: "" } },
      graphRAGEventsPerCharacter: 15
    });
    expect(settings.enableLlmTranslation).toBe(true);
    expect(settings.llmTranslationProvider).toBe("gemini");
    expect(settings.llmConfigs.gemini).toEqual({ model: "m", apiKey: "k", endpoint: "" });
    expect(settings.graphRAGEventsPerCharacter).toBe(15);
  });

  it("writes under classic's key and keeps the other fields", () => {
    const storage = memoryStorage({
      [CLASSIC_SETTINGS_STORAGE_KEY]: JSON.stringify({ lang: "ja" })
    });
    writeLlmSettings({ ...defaultLlmSettings(), enableLlmTranslation: true }, storage);
    const saved = JSON.parse(storage.getItem(CLASSIC_SETTINGS_STORAGE_KEY) ?? "{}");
    expect(saved.lang).toBe("ja");
    expect(saved.enableLlmTranslation).toBe(true);
    expect(saved.llmConfigVersion).toBe(1);
    expect(readLlmSettings(storage).enableLlmTranslation).toBe(true);
  });

  it("falls back to the defaults on unreadable storage", () => {
    const storage = memoryStorage({ [CLASSIC_SETTINGS_STORAGE_KEY]: "{" });
    expect(readLlmSettings(storage)).toEqual(defaultLlmSettings());
  });

  it("moves a v0 key into its provider and does not write the old field back", () => {
    const storage = memoryStorage({
      [CLASSIC_SETTINGS_STORAGE_KEY]: JSON.stringify({
        llmTranslationProvider: "anthropic",
        llmApiKey: "TEST_KEY",
        llmModel: "m"
      })
    });
    const settings = readLlmSettings(storage);
    expect(settings.llmConfigs.anthropic).toMatchObject({ apiKey: "TEST_KEY", model: "m" });

    settings.llmConfigs.anthropic.apiKey = "";
    writeLlmSettings(settings, storage);
    const saved = JSON.parse(storage.getItem(CLASSIC_SETTINGS_STORAGE_KEY) ?? "{}");
    expect(saved).not.toHaveProperty("llmApiKey");
    expect(saved).not.toHaveProperty("llmModel");
    expect(readLlmSettings(storage).llmConfigs.anthropic.apiKey).toBe("");
  });

  describe("where the browser denies storage", () => {
    const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
    afterEach(() => {
      if (original) Object.defineProperty(globalThis, "localStorage", original);
      else Reflect.deleteProperty(globalThis, "localStorage");
    });

    it("reads the defaults and skips saving when reaching localStorage throws", () => {
      Object.defineProperty(globalThis, "localStorage", {
        configurable: true,
        get() {
          throw new DOMException("blocked", "SecurityError");
        }
      });
      expect(readLlmSettings()).toEqual(defaultLlmSettings());
      expect(() => writeLlmSettings(defaultLlmSettings())).not.toThrow();
    });

    it("reads the defaults and skips saving when its methods throw", () => {
      const denied = (): never => {
        throw new DOMException("blocked", "SecurityError");
      };
      const storage = { ...memoryStorage(), getItem: denied, setItem: denied };
      expect(readLlmSettings(storage)).toEqual(defaultLlmSettings());
      expect(() => writeLlmSettings(defaultLlmSettings(), storage)).not.toThrow();
    });
  });
});
