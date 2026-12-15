import { describe, expect, it, vi } from "vitest";
import {
  anthropicMessagesUrl,
  callWithStructuredOutput,
  geminiGenerateUrl,
  openAiCompletionsUrl,
  readAnthropicToolStream,
  stripCodeFence,
  toGeminiSchema
} from "#classic/story/llm-client.js";
import {
  defaultLlmTranslationSettings,
  hasLlmApiKey,
  parseLlmTranslationSettings,
  readLlmTranslationSettings,
  writeLlmTranslationSettings
} from "#classic/story/llm-settings.js";
import {
  collectTranslationItems,
  createUserMessage,
  fitTranslationToDialog,
  parseBatchResponse,
  resolveTranslatedText,
  translateScenario,
  translationCacheKey,
  TRANSLATION_CHUNK_SIZE,
  TRANSLATION_LINE_COLUMNS,
  TRANSLATION_MAX_LINES
} from "#classic/story/llm-translation.js";
import {
  SnippetAction,
  SpecialEffectType,
  type IScenarioData
} from "#media-lab/lib/story/scenario-types.js";

const scenario = {
  ScenarioId: "event_01_01",
  Snippets: [
    { Action: SnippetAction.SpecialEffect, ReferenceIndex: 0 },
    { Action: SnippetAction.Talk, ReferenceIndex: 0 },
    { Action: SnippetAction.SpecialEffect, ReferenceIndex: 1 },
    { Action: SnippetAction.Talk, ReferenceIndex: 1 },
    { Action: SnippetAction.Talk, ReferenceIndex: 2 }
  ],
  TalkData: [
    {
      WindowDisplayName: "一歌",
      Body: "おはよう",
      LipSync: 1,
      Motions: [{ MotionName: "smile_01", FacialName: "" }]
    },
    { WindowDisplayName: "咲希", Body: "(どうしよう)", LipSync: 2, Motions: [] },
    { WindowDisplayName: "", Body: "  ", Motions: [] }
  ],
  SpecialEffectData: [
    { EffectType: SpecialEffectType.Telop, StringVal: "教室" },
    { EffectType: SpecialEffectType.FullScreenText, StringVal: "その日" }
  ]
} as unknown as IScenarioData;

describe("LLM settings", () => {
  it("reads classic's v1 snapshot", () => {
    const settings = parseLlmTranslationSettings({
      enableLlmTranslation: true,
      llmTranslationProvider: "anthropic",
      llmConfigs: { anthropic: { model: "m", apiKey: "k", endpoint: "" } },
      llmConfigVersion: 1,
      targetLanguage: "fr",
      showOriginalText: false,
      additionalSystemPrompt: "x"
    });
    expect(settings.llmTranslationProvider).toBe("anthropic");
    expect(settings.llmConfigs.anthropic.apiKey).toBe("k");
    expect(settings.llmConfigs.gemini).toEqual({ model: "", apiKey: "", endpoint: "" });
    expect(settings.showOriginalText).toBe(false);
    expect(hasLlmApiKey(settings)).toBe(true);
  });

  it("migrates classic's v0 fields into the provider bucket", () => {
    const settings = parseLlmTranslationSettings({
      llmTranslationProvider: "openrouter",
      llmModel: "a/b",
      llmApiKey: "k"
    });
    expect(settings.llmTranslationProvider).toBe("openai-compatible");
    expect(settings.llmConfigs["openai-compatible"]).toEqual({
      model: "a/b",
      apiKey: "k",
      endpoint: "https://openrouter.ai/api/v1/chat/completions"
    });
  });

  it("falls back to defaults for a missing or broken entry", () => {
    expect(readLlmTranslationSettings({ getItem: () => null })).toEqual(
      defaultLlmTranslationSettings()
    );
    expect(readLlmTranslationSettings({ getItem: () => "{" })).toEqual(
      defaultLlmTranslationSettings()
    );
  });
  it("writes the LLM fields into the shared settings object and keeps the rest", () => {
    const saved = new Map<string, string>([
      ["settings", JSON.stringify({ lang: "ja", graphRAGEventsPerCharacter: 4 })]
    ]);
    const storage = {
      getItem: (key: string) => saved.get(key) ?? null,
      setItem: (key: string, value: string) => void saved.set(key, value)
    };
    const settings = { ...defaultLlmTranslationSettings(), enableLlmTranslation: true };
    settings.llmConfigs.gemini = { model: "g", apiKey: "k", endpoint: "" };
    expect(writeLlmTranslationSettings(settings, storage)).toBe(true);
    const written = JSON.parse(saved.get("settings") ?? "{}");
    expect(written.lang).toBe("ja");
    expect(written.graphRAGEventsPerCharacter).toBe(4);
    expect(written.llmConfigVersion).toBe(1);
    expect(readLlmTranslationSettings(storage)).toEqual(settings);
  });

  it("removes the migrated v0 fields, so a cleared key leaves no copy behind", () => {
    let value = JSON.stringify({ lang: "ja", llmApiKey: "OLD", llmModel: "m", llmApiEndpoint: "" });
    const storage = {
      getItem: () => value,
      setItem: (_key: string, next: string) => void (value = next)
    };
    const settings = readLlmTranslationSettings(storage);
    expect(settings.llmConfigs["openai-compatible"].apiKey).toBe("OLD");
    settings.llmConfigs["openai-compatible"].apiKey = "";
    writeLlmTranslationSettings(settings, storage);
    expect(value).not.toContain("OLD");
    expect(JSON.parse(value)).not.toHaveProperty("llmModel");
    expect(JSON.parse(value).lang).toBe("ja");
    expect(readLlmTranslationSettings(storage).llmConfigs["openai-compatible"].apiKey).toBe("");
  });

  it("reports a write the full storage refused", () => {
    const storage = {
      getItem: () => null,
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      }
    };
    expect(writeLlmTranslationSettings(defaultLlmTranslationSettings(), storage)).toBe(false);
  });

  it("falls back to defaults where reading localStorage itself throws", () => {
    vi.stubGlobal("localStorage", undefined);
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new DOMException("denied", "SecurityError");
      }
    });
    try {
      expect(readLlmTranslationSettings()).toEqual(defaultLlmTranslationSettings());
      expect(writeLlmTranslationSettings(defaultLlmTranslationSettings())).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("LLM client", () => {
  it("normalises pasted endpoints", () => {
    expect(openAiCompletionsUrl("https://x.test/v1/chat/completions")).toBe(
      "https://x.test/v1/chat/completions"
    );
    expect(openAiCompletionsUrl(undefined)).toBe("https://api.openai.com/v1/chat/completions");
    expect(anthropicMessagesUrl("https://p.test/v1/messages")).toBe("https://p.test/v1/messages");
    expect(geminiGenerateUrl("https://g.test/{model}:go", "m")).toBe("https://g.test/m:go");
    expect(geminiGenerateUrl("https://g.test/{model}:go", "a b/c")).toBe(
      "https://g.test/a%20b%2Fc:go"
    );
    expect(toGeminiSchema({ type: "object", additionalProperties: false })).toEqual({
      type: "OBJECT"
    });
    expect(stripCodeFence('```json\n{"a":1}\n```')).toBe('{"a":1}');
  });

  it("sends the key only to the configured OpenAI-compatible endpoint", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ choices: [{ message: { content: '{"translations":[]}' } }] }))
    );
    const text = await callWithStructuredOutput(
      { provider: "openai-compatible", apiKey: "secret", apiEndpoint: "https://llm.test/v1" },
      "sys",
      "user",
      {},
      { fetch: fetchMock as unknown as typeof fetch }
    );
    expect(text).toBe('{"translations":[]}');
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://llm.test/v1/chat/completions");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer secret");
  });

  const providers = ["openai-compatible", "anthropic", "gemini"] as const;
  const okResponse = (provider: (typeof providers)[number]): Response =>
    new Response(
      provider === "openai-compatible"
        ? JSON.stringify({ choices: [{ message: { content: "{}" } }] })
        : provider === "anthropic"
          ? 'data: {"type":"content_block_delta","delta":{"type":"input_json_delta","partial_json":"{}"}}\n'
          : JSON.stringify({ candidates: [{ content: { parts: [{ text: "{}" }] } }] })
    );

  it.each(providers)(
    "never sends the %s key to a page-relative or non-http endpoint",
    async (provider) => {
      for (const apiEndpoint of [
        "api.example.test/v1",
        "/api/v1",
        `${location.origin}/v1`,
        "javascript:alert(1)",
        "file:///C:/key",
        "https:/evil.example/v1",
        "https:evil.example/v1",
        "https:\\\\evil.example/v1",
        "https:/\\evil.example/v1",
        "https://ev il.example/v1",
        "https://ev\til.example/v1",
        "https://evil.example/\u0000v1"
      ]) {
        const fetchMock = vi.fn(async () => okResponse(provider));
        await expect(
          callWithStructuredOutput(
            { provider, apiKey: "secret", apiEndpoint },
            "sys",
            "user",
            {},
            { fetch: fetchMock as unknown as typeof fetch }
          ),
          apiEndpoint
        ).rejects.toThrow(/was not sent/);
        expect(fetchMock, apiEndpoint).not.toHaveBeenCalled();
      }
    }
  );

  it.each(providers)("sends the %s key to an https or local http endpoint", async (provider) => {
    for (const apiEndpoint of ["https://llm.example.test/v1", "http://localhost:11434/v1"]) {
      const fetchMock = vi.fn(async () => okResponse(provider));
      const text = await callWithStructuredOutput(
        { provider, apiKey: "secret", apiEndpoint },
        "sys",
        "user",
        {},
        { fetch: fetchMock as unknown as typeof fetch }
      );
      expect(text).toBe("{}");
      expect(fetchMock, apiEndpoint).toHaveBeenCalledOnce();
      const [url] = fetchMock.mock.calls[0] as unknown as [string];
      expect(new URL(url).origin).toBe(new URL(apiEndpoint).origin);
    }
  });

  it.each(providers)("fetches the %s endpoint in its parsed, canonical form", async (provider) => {
    const fetchMock = vi.fn(async () => okResponse(provider));
    await callWithStructuredOutput(
      { provider, apiKey: "secret", apiEndpoint: "HTTPS://LLM.Example.Test/a/../v1" },
      "sys",
      "user",
      {},
      { fetch: fetchMock as unknown as typeof fetch }
    );
    const [url] = fetchMock.mock.calls[0] as unknown as [string];
    expect(url).toMatch(/^https:\/\/llm\.example\.test\/v1(\/|$)/);
  });

  it.each(providers)("refuses redirects for the %s request", async (provider) => {
    const fetchMock = vi.fn(async () => okResponse(provider));
    await callWithStructuredOutput(
      { provider, apiKey: "secret", apiEndpoint: "https://llm.example.test/v1" },
      "sys",
      "user",
      {},
      { fetch: fetchMock as unknown as typeof fetch }
    );
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.redirect).toBe("error");
    expect(new Request(url, init).redirect).toBe("error");
  });

  // A gateway may echo the rejected key; it must not reach an error message.
  const CANARY = "sk-canary-0123456789";
  const callWith = (provider: (typeof providers)[number], response: () => Response) =>
    callWithStructuredOutput(
      { provider, apiKey: CANARY, apiEndpoint: "https://llm.example.test/v1" },
      "sys",
      "user",
      {},
      { fetch: (async () => response()) as unknown as typeof fetch }
    );
  const messageOf = async (promise: Promise<unknown>): Promise<string> => {
    try {
      await promise;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
    throw new Error("expected a rejection");
  };

  it.each(providers)("keeps an echoed key out of the %s HTTP error", async (provider) => {
    for (const status of [400, 401, 429, 502]) {
      const message = await messageOf(
        callWith(
          provider,
          () =>
            new Response(JSON.stringify({ error: { message: `invalid key ${CANARY}` } }), {
              status
            })
        )
      );
      expect(message).toContain(`(${status})`);
      expect(message).not.toContain(CANARY);
    }
  });

  it.each(["openai-compatible", "gemini"] as const)(
    "keeps an echoed key out of the %s error for a body that is not JSON",
    async (provider) => {
      const message = await messageOf(callWith(provider, () => new Response(`key ${CANARY}`)));
      expect(message).toMatch(/not JSON/);
      expect(message).not.toContain(CANARY);
    }
  );

  it("keeps an echoed key out of an Anthropic stream error", async () => {
    const message = await messageOf(
      callWith(
        "anthropic",
        () =>
          new Response(
            `data: {"type":"error","error":{"type":"authentication_error","message":"bad key ${CANARY}"}}\n`
          )
      )
    );
    expect(message).toMatch(/^Anthropic API error/);
    expect(message).not.toContain(CANARY);
  });

  it.each(providers)("keeps a transport error's text out of the %s error", async (provider) => {
    const message = await messageOf(
      callWithStructuredOutput(
        { provider, apiKey: CANARY, apiEndpoint: "https://llm.example.test/v1" },
        "sys",
        "user",
        {},
        {
          fetch: (async () => {
            throw new TypeError(`redirect to https://evil.example/?k=${CANARY}`);
          }) as unknown as typeof fetch
        }
      )
    );
    expect(message).not.toContain(CANARY);
  });

  it("collects the tool input from an Anthropic stream", async () => {
    const events = [
      'data: {"type":"content_block_delta","delta":{"type":"input_json_delta","partial_json":"{\\"transl"}}',
      'data: {"type":"content_block_delta","delta":{"type":"input_json_delta","partial_json":"ations\\":[]}"}}',
      'data: {"type":"message_stop"}'
    ].join("\n\n");
    const body = new Response(events).body as ReadableStream<Uint8Array>;
    expect(await readAnthropicToolStream(body)).toBe('{"translations":[]}');
  });
});

describe("LLM translation", () => {
  it("collects talk, telop and full-screen lines in story order", () => {
    const items = collectTranslationItems(scenario);
    expect(items.map((item) => [item.type, item.refIdx])).toEqual([
      ["telop", 0],
      ["talk", 0],
      ["fullscreen", 1],
      ["talk", 1]
    ]);
    expect(createUserMessage(items)).toContain("[2] [TALK] (一歌 | motion: smile_01) おはよう");
    expect(createUserMessage(items)).toContain("[4] [TALK] (咲希 | monologue) (どうしよう)");
  });

  it("rejects a reply of the wrong length", () => {
    expect(parseBatchResponse('{"translations":["a"]}', 2)).toBeNull();
    expect(parseBatchResponse('note {"translations":["a","b"]} end', 2)).toEqual(["a", "b"]);
  });

  it("keys translations like the player's text resolver", async () => {
    const settings = {
      ...defaultLlmTranslationSettings(),
      enableLlmTranslation: true
    };
    const call = vi.fn(async () =>
      JSON.stringify({ translations: ["Classroom", "Morning", "That day", "(What now)"] })
    );
    const { translations: result, complete } = await translateScenario(scenario, settings, {
      call
    });
    expect(complete).toBe(true);
    expect(Object.fromEntries(result)).toEqual({
      telop_0: "Classroom",
      talk_0: "Morning",
      fullscreen_texts_1: "That day",
      talk_1: "(What now)"
    });
    expect(resolveTranslatedText(result, true, "talk_0", "おはよう")).toEqual({
      displayText: "おはよう",
      translatedText: "Morning"
    });
    expect(resolveTranslatedText(result, false, "talk_0", "おはよう")).toEqual({
      displayText: "Morning",
      translatedText: null
    });
  });

  const longScenario = (lines: number): IScenarioData =>
    ({
      ScenarioId: "long",
      Snippets: Array.from({ length: lines }, (_, index) => ({
        Action: SnippetAction.Talk,
        ReferenceIndex: index
      })),
      TalkData: Array.from({ length: lines }, (_, index) => ({ Body: `line ${index}` }))
    }) as unknown as IScenarioData;
  const reply = (count: number, prefix: string): string =>
    JSON.stringify({ translations: Array.from({ length: count }, (_, i) => `${prefix}${i}`) });

  it("marks the result incomplete when a batch's reply is unusable", async () => {
    const call = vi
      .fn()
      .mockResolvedValueOnce(reply(TRANSLATION_CHUNK_SIZE, "t"))
      .mockResolvedValueOnce("not json");
    const result = await translateScenario(
      longScenario(TRANSLATION_CHUNK_SIZE + 1),
      defaultLlmTranslationSettings(),
      { call }
    );
    expect(result.complete).toBe(false);
    expect(result.translations.size).toBe(TRANSLATION_CHUNK_SIZE);
  });

  it("sends no further batch once the signal is aborted", async () => {
    const controller = new AbortController();
    const call = vi.fn(async () => {
      controller.abort();
      return reply(TRANSLATION_CHUNK_SIZE, "t");
    });
    await expect(
      translateScenario(longScenario(TRANSLATION_CHUNK_SIZE + 1), defaultLlmTranslationSettings(), {
        call,
        signal: controller.signal
      })
    ).rejects.toMatchObject({ name: "AbortError" });
    expect(call).toHaveBeenCalledOnce();
  });

  it("keys the cache by endpoint and additional prompt too", () => {
    const base = defaultLlmTranslationSettings();
    const withEndpoint = defaultLlmTranslationSettings();
    withEndpoint.llmConfigs["openai-compatible"].endpoint = "https://other.example.test/v1";
    const withPrompt = { ...defaultLlmTranslationSettings(), additionalSystemPrompt: "polite" };
    const keys = [base, withEndpoint, withPrompt].map((settings) =>
      translationCacheKey("s", settings)
    );
    expect(new Set(keys).size).toBe(3);
  });

  it("fits a many-line translation into the rows above the original", () => {
    const fitted = fitTranslationToDialog(Array(20).fill("a").join("\n"));
    expect(fitted.split("\n")).toEqual(["a", "a", Array(18).fill("a").join(" ")]);
    expect(fitTranslationToDialog("  a \n\n\n b  c ")).toBe("a\nb c");
  });

  it("cuts a very long translation with an ellipsis", () => {
    const room = TRANSLATION_MAX_LINES * TRANSLATION_LINE_COLUMNS;
    for (const [text, columns] of [
      ["x".repeat(5000), 1],
      ["字".repeat(1000), 2],
      ["😀".repeat(1000), 2]
    ] as const) {
      const fitted = fitTranslationToDialog(text);
      expect(fitted.endsWith("…")).toBe(true);
      expect([...fitted].length * columns).toBeLessThanOrEqual(room);
      expect([...fitted].length * columns).toBeGreaterThan(room - 4);
      // Whole characters only: no half of a surrogate pair is left before the ellipsis.
      expect(fitted.slice(0, -1).replaceAll([...text][0], "")).toBe("");
    }
    expect(fitTranslationToDialog("short")).toBe("short");
  });

  it("fits what the parser hands on", () => {
    const [fitted] = parseBatchResponse(
      JSON.stringify({ translations: [Array(20).fill("line").join("\n")] }),
      1
    )!;
    expect(fitted.split("\n")).toHaveLength(TRANSLATION_MAX_LINES);
  });

  it("throws when nothing usable comes back", async () => {
    await expect(
      translateScenario(scenario, defaultLlmTranslationSettings(), {
        call: async () => "nope"
      })
    ).rejects.toThrow(/no usable translations/);
  });
});
