// LLM translation and Graph RAG settings, kept in the localStorage "settings" object in the
// shape the story reader reads; other fields of that object are left as they are. The API key
// stays in this browser and goes only to the provider the visitor configures.

export const CLASSIC_SETTINGS_STORAGE_KEY = "settings";
/** The shape version of `llmConfigs` written here. */
export const LLM_CONFIG_VERSION = 1;

export const TRANSLATION_PROVIDERS = ["openai-compatible", "anthropic", "gemini"] as const;
export type TranslationProvider = (typeof TRANSLATION_PROVIDERS)[number];

export type LlmProviderConfig = { model: string; apiKey: string; endpoint: string };

export type LlmSettings = {
  enableLlmTranslation: boolean;
  llmTranslationProvider: TranslationProvider;
  llmConfigs: Record<TranslationProvider, LlmProviderConfig>;
  llmConfigVersion: number;
  targetLanguage: string;
  showOriginalText: boolean;
  additionalSystemPrompt: string;
  enableGraphRAG: boolean;
  graphRAGEventsPerCharacter: number;
  graphRAGMaxDirectCharacterRelations: number;
  graphRAGSimilarityThreshold: number;
  graphRAGIncludeFutureContext: boolean;
  graphRAGEmbeddingModel: string;
};

export const PROVIDER_LABELS: Record<TranslationProvider, string> = {
  "openai-compatible": "OpenAI compatible",
  anthropic: "Anthropic",
  gemini: "Gemini"
};

/** Embedding model choices for the knowledge graph (run in the browser). */
export const EMBEDDING_MODELS: readonly { id: string; name: string }[] = [
  { id: "Supabase/gte-small", name: "GTE-Small (Supabase)" },
  { id: "Xenova/all-MiniLM-L6-v2", name: "MiniLM-L6 v2" },
  { id: "Xenova/bge-small-en-v1.5", name: "BGE-Small EN v1.5" },
  { id: "Xenova/bge-base-en-v1.5", name: "BGE-Base EN v1.5" },
  { id: "Xenova/all-mpnet-base-v2", name: "MPNet Base v2" }
];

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

const emptyProviderConfig = (): LlmProviderConfig => ({ model: "", apiKey: "", endpoint: "" });

export const defaultLlmSettings = (): LlmSettings => ({
  enableLlmTranslation: false,
  llmTranslationProvider: "openai-compatible",
  llmConfigs: {
    "openai-compatible": emptyProviderConfig(),
    anthropic: emptyProviderConfig(),
    gemini: emptyProviderConfig()
  },
  llmConfigVersion: LLM_CONFIG_VERSION,
  targetLanguage: "en",
  showOriginalText: true,
  additionalSystemPrompt: "",
  enableGraphRAG: false,
  graphRAGEventsPerCharacter: 10,
  graphRAGMaxDirectCharacterRelations: 10,
  graphRAGSimilarityThreshold: 0.85,
  graphRAGIncludeFutureContext: true,
  graphRAGEmbeddingModel: "Supabase/gte-small"
});

const asRecord = (value: unknown): Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};

const text = (value: unknown, fallback: string): string =>
  typeof value === "string" ? value : fallback;
const flag = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;
const number = (value: unknown, fallback: number): number =>
  typeof value === "number" && Number.isFinite(value) ? value : fallback;

/** "google" is read as "gemini"; anything unknown is OpenAI compatible. */
const parseProvider = (value: unknown): TranslationProvider =>
  value === "anthropic"
    ? "anthropic"
    : value === "gemini" || value === "google"
      ? "gemini"
      : "openai-compatible";

/** The shared model, key and endpoint of the v0 shape, which `llmConfigs` replaced. */
const LEGACY_LLM_FIELDS = ["llmModel", "llmApiKey", "llmApiEndpoint"] as const;

/**
 * Reads the LLM fields of a settings snapshot, with defaults. A v0 snapshot's shared model, key
 * and endpoint move into its provider's own entry, as the media lab's story reader reads them.
 */
export const parseLlmSettings = (snapshot: unknown): LlmSettings => {
  const source = asRecord(snapshot);
  const defaults = defaultLlmSettings();
  const configs = asRecord(source.llmConfigs);
  const providerConfig = (provider: TranslationProvider): LlmProviderConfig => {
    const config = asRecord(configs[provider]);
    return {
      model: text(config.model, ""),
      apiKey: text(config.apiKey, ""),
      endpoint: text(config.endpoint, "")
    };
  };
  const llmConfigs: Record<TranslationProvider, LlmProviderConfig> = {
    "openai-compatible": providerConfig("openai-compatible"),
    anthropic: providerConfig("anthropic"),
    gemini: providerConfig("gemini")
  };
  const provider = parseProvider(source.llmTranslationProvider);
  const version = typeof source.llmConfigVersion === "number" ? source.llmConfigVersion : 0;
  if (version < 1) {
    const config = llmConfigs[provider];
    if (typeof source.llmModel === "string") config.model = source.llmModel;
    if (typeof source.llmApiKey === "string") config.apiKey = source.llmApiKey;
    let endpoint = text(source.llmApiEndpoint, "");
    if (source.llmTranslationProvider === "openrouter" && !endpoint.trim()) {
      endpoint = "https://openrouter.ai/api/v1/chat/completions";
    }
    if (endpoint) config.endpoint = endpoint;
  }
  return {
    enableLlmTranslation: flag(source.enableLlmTranslation, defaults.enableLlmTranslation),
    llmTranslationProvider: provider,
    llmConfigs,
    llmConfigVersion: LLM_CONFIG_VERSION,
    targetLanguage: text(source.targetLanguage, defaults.targetLanguage),
    showOriginalText: flag(source.showOriginalText, defaults.showOriginalText),
    additionalSystemPrompt: text(source.additionalSystemPrompt, defaults.additionalSystemPrompt),
    enableGraphRAG: flag(source.enableGraphRAG, defaults.enableGraphRAG),
    graphRAGEventsPerCharacter: number(
      source.graphRAGEventsPerCharacter,
      defaults.graphRAGEventsPerCharacter
    ),
    graphRAGMaxDirectCharacterRelations: number(
      source.graphRAGMaxDirectCharacterRelations,
      defaults.graphRAGMaxDirectCharacterRelations
    ),
    graphRAGSimilarityThreshold: number(
      source.graphRAGSimilarityThreshold,
      defaults.graphRAGSimilarityThreshold
    ),
    graphRAGIncludeFutureContext: flag(
      source.graphRAGIncludeFutureContext,
      defaults.graphRAGIncludeFutureContext
    ),
    graphRAGEmbeddingModel: text(source.graphRAGEmbeddingModel, defaults.graphRAGEmbeddingModel)
  };
};

const readSnapshot = (storage: Pick<Storage, "getItem">): Record<string, unknown> => {
  try {
    return asRecord(JSON.parse(storage.getItem(CLASSIC_SETTINGS_STORAGE_KEY) ?? "null"));
  } catch {
    return {};
  }
};

/** The saved LLM settings; defaults when storage is unavailable or holds nothing readable. */
export const readLlmSettings = (storage?: Pick<Storage, "getItem">): LlmSettings => {
  try {
    // Reading `localStorage` itself throws where the browser denies storage.
    const store = storage ?? globalThis.localStorage;
    return parseLlmSettings(store ? readSnapshot(store) : null);
  } catch {
    return defaultLlmSettings();
  }
};

/** Saves the LLM fields into the settings object, keeping its other fields. */
export const writeLlmSettings = (
  settings: LlmSettings,
  storage?: Pick<Storage, "getItem" | "setItem">
): void => {
  try {
    const store = storage ?? globalThis.localStorage;
    if (!store) return;
    const snapshot = readSnapshot(store);
    // Read into `llmConfigs` above; kept, a key the visitor cleared would stay saved.
    for (const field of LEGACY_LLM_FIELDS) delete snapshot[field];
    store.setItem(
      CLASSIC_SETTINGS_STORAGE_KEY,
      JSON.stringify({ ...snapshot, ...settings, llmConfigVersion: LLM_CONFIG_VERSION })
    );
  } catch {
    // Storage can be unavailable in privacy-restricted browsing contexts.
  }
};
