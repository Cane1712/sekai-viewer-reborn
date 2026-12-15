// The LLM translation settings in the `settings` localStorage entry, which the content site's
// Settings page writes with the same shapes.

export const LLM_SETTINGS_STORAGE_KEY = "settings";

export const TRANSLATION_PROVIDERS = ["openai-compatible", "anthropic", "gemini"] as const;
export type TranslationProvider = (typeof TRANSLATION_PROVIDERS)[number];

export interface LlmProviderConfig {
  model: string;
  apiKey: string;
  endpoint: string;
}

export interface LlmTranslationSettings {
  enableLlmTranslation: boolean;
  llmTranslationProvider: TranslationProvider;
  llmConfigs: Record<TranslationProvider, LlmProviderConfig>;
  targetLanguage: string;
  showOriginalText: boolean;
  additionalSystemPrompt: string;
  enableGraphRAG: boolean;
}

const emptyConfig = (): LlmProviderConfig => ({ model: "", apiKey: "", endpoint: "" });

export const defaultLlmTranslationSettings = (): LlmTranslationSettings => ({
  enableLlmTranslation: false,
  llmTranslationProvider: "openai-compatible",
  llmConfigs: {
    "openai-compatible": emptyConfig(),
    anthropic: emptyConfig(),
    gemini: emptyConfig()
  },
  targetLanguage: "en",
  showOriginalText: true,
  additionalSystemPrompt: "",
  enableGraphRAG: false
});

type SnapshotRecord = Record<string, unknown>;

const isRecord = (value: unknown): value is SnapshotRecord =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const str = (value: unknown, fallback: string): string =>
  typeof value === "string" ? value : fallback;

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

const isProvider = (value: unknown): value is TranslationProvider =>
  typeof value === "string" && (TRANSLATION_PROVIDERS as readonly string[]).includes(value);

/** The v0 provider enum folded into the three current providers. */
const legacyProvider = (value: unknown): TranslationProvider =>
  value === "anthropic"
    ? "anthropic"
    : value === "gemini" || value === "google"
      ? "gemini"
      : "openai-compatible";

const readConfig = (value: unknown): LlmProviderConfig =>
  isRecord(value)
    ? {
        model: str(value.model, ""),
        apiKey: str(value.apiKey, ""),
        endpoint: str(value.endpoint, "")
      }
    : emptyConfig();

/**
 * Reads the LLM fields of a Settings snapshot, applying the v0 to v1 migration
 * (shared `llmModel` / `llmApiKey` / `llmApiEndpoint` moved into the provider's own bucket).
 */
export const parseLlmTranslationSettings = (snapshot: unknown): LlmTranslationSettings => {
  const settings = defaultLlmTranslationSettings();
  if (!isRecord(snapshot)) return settings;

  const configs = isRecord(snapshot.llmConfigs) ? snapshot.llmConfigs : {};
  for (const provider of TRANSLATION_PROVIDERS) {
    settings.llmConfigs[provider] = readConfig(configs[provider]);
  }

  const version = typeof snapshot.llmConfigVersion === "number" ? snapshot.llmConfigVersion : 0;
  if (version < 1) {
    const raw = snapshot.llmTranslationProvider;
    const target = typeof raw === "string" ? legacyProvider(raw) : "openai-compatible";
    settings.llmTranslationProvider = target;
    const config = settings.llmConfigs[target];
    if (typeof snapshot.llmModel === "string") config.model = snapshot.llmModel;
    if (typeof snapshot.llmApiKey === "string") config.apiKey = snapshot.llmApiKey;
    let endpoint = typeof snapshot.llmApiEndpoint === "string" ? snapshot.llmApiEndpoint : "";
    if (raw === "openrouter" && !endpoint.trim()) {
      endpoint = "https://openrouter.ai/api/v1/chat/completions";
    }
    if (endpoint) config.endpoint = endpoint;
  } else if (isProvider(snapshot.llmTranslationProvider)) {
    settings.llmTranslationProvider = snapshot.llmTranslationProvider;
  }

  settings.enableLlmTranslation = bool(snapshot.enableLlmTranslation, false);
  settings.targetLanguage = str(snapshot.targetLanguage, "en") || "en";
  settings.showOriginalText = bool(snapshot.showOriginalText, true);
  settings.additionalSystemPrompt = str(snapshot.additionalSystemPrompt, "");
  settings.enableGraphRAG = bool(snapshot.enableGraphRAG, false);
  return settings;
};

/** Defaults when absent or unreadable. */
export const readLlmTranslationSettings = (
  storage?: Pick<Storage, "getItem">
): LlmTranslationSettings => {
  try {
    // Reading `localStorage` itself throws where the browser denies storage.
    const raw = (storage ?? globalThis.localStorage)?.getItem(LLM_SETTINGS_STORAGE_KEY);
    return parseLlmTranslationSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return defaultLlmTranslationSettings();
  }
};

/** Whether the active provider has a key. */
export const hasLlmApiKey = (settings: LlmTranslationSettings): boolean =>
  Boolean(settings.llmConfigs[settings.llmTranslationProvider]?.apiKey);

// The writing half must save what the content site's Settings page saves, leaving every other
// field of the object as it was.

/** The shape of `llmConfigs` written here. */
export const LLM_CONFIG_VERSION = 1;

export const PROVIDER_LABELS: Record<TranslationProvider, string> = {
  "openai-compatible": "OpenAI compatible",
  anthropic: "Anthropic",
  gemini: "Gemini"
};

export const getDefaultModelForProvider = (provider: TranslationProvider): string =>
  ({
    "openai-compatible": "gpt-4o-mini",
    anthropic: "claude-sonnet-5",
    gemini: "gemini-3.5-flash"
  })[provider];

export const getDefaultEndpointForProvider = (
  provider: TranslationProvider,
  model?: string
): string => {
  if (provider === "openai-compatible") return "https://api.openai.com/v1";
  if (provider === "anthropic") return "https://api.anthropic.com";
  return `https://generativelanguage.googleapis.com/v1beta/models/${model?.trim() || "{model}"}:generateContent`;
};

const readSnapshot = (storage: Pick<Storage, "getItem">): SnapshotRecord => {
  try {
    const value: unknown = JSON.parse(storage.getItem(LLM_SETTINGS_STORAGE_KEY) ?? "null");
    return isRecord(value) ? value : {};
  } catch {
    return {};
  }
};

/**
 * Saves the LLM fields into this browser's settings object, keeping its other fields
 * (the knowledge graph's tuning values among them). Nothing is sent anywhere. False when the
 * browser blocks storage or it is full.
 */
export const writeLlmTranslationSettings = (
  settings: LlmTranslationSettings,
  storage?: Pick<Storage, "getItem" | "setItem">
): boolean => {
  try {
    const store = storage ?? globalThis.localStorage;
    if (!store) return false;
    const snapshot = readSnapshot(store);
    // The v0 fields were folded into `llmConfigs` on reading; kept, a cleared key would survive.
    for (const field of ["llmModel", "llmApiKey", "llmApiEndpoint"]) delete snapshot[field];
    store.setItem(
      LLM_SETTINGS_STORAGE_KEY,
      JSON.stringify({ ...snapshot, ...settings, llmConfigVersion: LLM_CONFIG_VERSION })
    );
    return true;
  } catch {
    return false;
  }
};
