// One structured-output call to the visitor's own provider. The key travels only from this
// browser to the endpoint the visitor configured; it is never sent to our server or logged.

import { resolveApiKeyUrl } from "@platform/ui-classic/llm-endpoint";
import type { LlmProviderConfig, TranslationProvider } from "#classic/story/llm-settings.js";

export interface LlmApiConfig {
  provider: TranslationProvider;
  apiKey: string;
  apiEndpoint?: string;
  model?: string;
}

export const getDefaultModelForProvider = (provider: TranslationProvider): string =>
  provider === "openai-compatible"
    ? "gpt-4o-mini"
    : provider === "anthropic"
      ? "claude-sonnet-5"
      : "gemini-3.5-flash";

export const toLlmApiConfig = (
  provider: TranslationProvider,
  config: LlmProviderConfig
): LlmApiConfig => ({
  provider,
  apiKey: config.apiKey,
  apiEndpoint: config.endpoint,
  model: config.model
});

type Fetch = typeof fetch;

const MAX_TOKENS = 32000;
const TEMPERATURE = 0.3;

/** OpenAI-compatible base URL without a pasted `/chat/completions` or `/completions`. */
export const openAiCompletionsUrl = (endpoint: string | undefined): string => {
  const base = (endpoint?.trim() || "https://api.openai.com/v1")
    .replace(/\/+$/, "")
    .replace(/\/chat\/completions$/, "")
    .replace(/\/completions$/, "");
  return `${base}/chat/completions`;
};

/** Anthropic base URL without a pasted `/v1/messages` or `/v1`. */
export const anthropicMessagesUrl = (endpoint: string | undefined): string => {
  const base = (endpoint?.trim() || "https://api.anthropic.com")
    .replace(/(\/v1)?\/messages(?:\/v1\/messages)*\/?$/i, "")
    .replace(/\/v1\/?$/i, "")
    .replace(/\/+$/, "");
  return `${base}/v1/messages`;
};

/** Gemini generateContent URL; a custom endpoint may carry a `{model}` placeholder. */
export const geminiGenerateUrl = (endpoint: string | undefined, model: string): string => {
  const custom = endpoint?.trim();
  if (custom) return custom.replace("{model}", encodeURIComponent(model));
  return `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
};

/** Gemini's schema dialect: upper-case types, no `additionalProperties`. */
export const toGeminiSchema = (schema: unknown): unknown => {
  if (Array.isArray(schema)) return schema.map(toGeminiSchema);
  if (schema && typeof schema === "object") {
    const result: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(schema)) {
      if (key === "additionalProperties") continue;
      result[key] =
        key === "type" && typeof value === "string" ? value.toUpperCase() : toGeminiSchema(value);
    }
    return result;
  }
  return schema;
};

export const stripCodeFence = (raw: string): string => {
  if (!raw) return raw;
  let match = /^\s*```[a-zA-Z]*[ \t]*\r?\n([\s\S]*?)\r?\n?```\s*$/.exec(raw);
  if (match) return match[1].trim();
  match = /```[a-zA-Z]*[ \t]*\r?\n([\s\S]*?)\r?\n?```/.exec(raw);
  return match?.[1]?.trim() || raw;
};

export const sanitizeControlCharacters = (input: string): string =>
  // eslint-disable-next-line no-control-regex
  input.replace(/[\x00-\x1F\x7F]/g, (char) =>
    char === "\n" || char === "\r" || char === "\t"
      ? char
      : `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`
  );

const clean = (raw: string): string => sanitizeControlCharacters(stripCodeFence(raw.trim()));

// Error messages are built only from the status code and these fixed texts: a provider or
// gateway may echo the rejected key in its response body, and these messages are logged and shown.
const statusCategory = (status: number): string =>
  status === 401 || status === 403
    ? "the API key was rejected"
    : status === 404
      ? "the endpoint or model was not found"
      : status === 429
        ? "too many requests or quota exceeded"
        : status >= 500
          ? "the provider had a server error"
          : "the request was refused";

const failure = (name: string, response: Response): Error =>
  new Error(`${name} error (${response.status}): ${statusCategory(response.status)}`);

const readJson = async <T>(name: string, response: Response): Promise<T> => {
  try {
    return (await response.json()) as T;
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    // eslint-disable-next-line preserve-caught-error -- the parser's message quotes the body
    throw new Error(`${name} returned a response that is not JSON`);
  }
};

/**
 * Sends a request that carries the API key, refusing any URL but the provider's own and any
 * redirect, which would carry the key's header to wherever the provider points.
 */
const fetchWithKey = async (
  name: string,
  fetchFn: Fetch,
  url: string,
  init: RequestInit
): Promise<Response> => {
  const allowed = resolveApiKeyUrl(url);
  if (allowed === null) {
    throw new Error(
      "The API endpoint must be a full http:// or https:// address of the provider. The request was not sent."
    );
  }
  try {
    return await fetchFn(allowed, { ...init, redirect: "error" });
  } catch (error) {
    if (error instanceof Error && error.name === "AbortError") throw error;
    // eslint-disable-next-line preserve-caught-error -- a transport error's text is not ours
    throw new Error(`${name} could not be reached, or it answered with a redirect`);
  }
};

/** Collects the forced tool call's JSON from an Anthropic server-sent event stream. */
export const readAnthropicToolStream = async (
  body: ReadableStream<Uint8Array>
): Promise<string> => {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let json = "";
  let streamError: string | null = null;
  const handle = (line: string): void => {
    if (!line.startsWith("data:")) return;
    const payload = line.slice(5).trim();
    if (!payload) return;
    let event: {
      type?: string;
      delta?: { type?: string; partial_json?: string };
      error?: { type?: string };
    };
    try {
      event = JSON.parse(payload);
    } catch {
      return;
    }
    if (event.type === "content_block_delta" && event.delta?.type === "input_json_delta") {
      json += event.delta.partial_json ?? "";
    } else if (event.type === "error") {
      // The event's own message is not used, for the same reason as `failure`.
      const type = event.error?.type;
      streamError =
        type === "overloaded_error"
          ? "the provider is overloaded"
          : type === "rate_limit_error"
            ? "too many requests or quota exceeded"
            : "the response stopped with an error";
    }
  };
  for (;;) {
    const { done, value } = await reader.read().catch((error: unknown) => {
      if (error instanceof Error && error.name === "AbortError") throw error;
      throw new Error("Anthropic API error: the response stream broke off");
    });
    if (value) buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split(/\r?\n/);
    buffer = done ? "" : (lines.pop() ?? "");
    for (const line of lines) handle(line);
    if (done) break;
  }
  if (buffer) handle(buffer);
  if (streamError) throw new Error(`Anthropic API error: ${streamError}`);
  if (!json) throw new Error("Anthropic API returned no tool_use block");
  return json;
};

/** Returns the provider's JSON text for the given schema. */
export const callWithStructuredOutput = async (
  config: LlmApiConfig,
  systemPrompt: string,
  userMessage: string,
  schema: object,
  options: { fetch?: Fetch; signal?: AbortSignal; toolName?: string } = {}
): Promise<string> => {
  const fetchFn = options.fetch ?? fetch;
  const model = config.model?.trim() || getDefaultModelForProvider(config.provider);
  const signal = options.signal;

  if (config.provider === "openai-compatible") {
    const response = await fetchWithKey(
      "OpenAI compatible API",
      fetchFn,
      openAiCompletionsUrl(config.apiEndpoint),
      {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${config.apiKey}`
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: "system", content: systemPrompt },
            { role: "user", content: userMessage }
          ],
          max_tokens: MAX_TOKENS,
          temperature: TEMPERATURE,
          response_format: {
            type: "json_schema",
            json_schema: { name: "structured_output", schema }
          }
        })
      }
    );
    if (!response.ok) throw failure("OpenAI compatible API", response);
    const data = await readJson<{
      choices?: { message?: { content?: string } }[];
    }>("OpenAI compatible API", response);
    return clean(data.choices?.[0]?.message?.content ?? "");
  }

  if (config.provider === "anthropic") {
    const toolName = options.toolName ?? "store_structured_output";
    const response = await fetchWithKey(
      "Anthropic API",
      fetchFn,
      anthropicMessagesUrl(config.apiEndpoint),
      {
        method: "POST",
        signal,
        headers: {
          "Content-Type": "application/json",
          "x-api-key": config.apiKey,
          "anthropic-version": "2023-06-01",
          "anthropic-dangerous-direct-browser-access": "true"
        },
        // Streamed: long outputs exceed a single non-streamed request's limit.
        body: JSON.stringify({
          model,
          max_tokens: MAX_TOKENS,
          temperature: TEMPERATURE,
          stream: true,
          system: systemPrompt,
          messages: [{ role: "user", content: userMessage }],
          tools: [
            {
              name: toolName,
              description: "Return the structured output matching the schema.",
              input_schema: schema
            }
          ],
          tool_choice: { type: "tool", name: toolName }
        })
      }
    );
    if (!response.ok || !response.body) throw failure("Anthropic API", response);
    return readAnthropicToolStream(response.body);
  }

  const response = await fetchWithKey(
    "Gemini API",
    fetchFn,
    geminiGenerateUrl(config.apiEndpoint, model),
    {
      method: "POST",
      signal,
      headers: { "Content-Type": "application/json", "x-goog-api-key": config.apiKey },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: "user", parts: [{ text: userMessage }] }],
        generationConfig: {
          responseMimeType: "application/json",
          responseSchema: toGeminiSchema(schema),
          temperature: TEMPERATURE,
          maxOutputTokens: MAX_TOKENS
        }
      })
    }
  );
  if (!response.ok) throw failure("Gemini API", response);
  const data = await readJson<{
    candidates?: { content?: { parts?: { text?: string }[] } }[];
  }>("Gemini API", response);
  return clean(data.candidates?.[0]?.content?.parts?.[0]?.text ?? "");
};
