import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createRemoteI18nRuntime,
  createScopedI18nLoader,
  DEFAULT_UI_LOCALE,
  getUiLocaleDirection,
  normalizeUiLocale,
  onLateI18nMessages,
  repoLocaleByUiLocale,
  resolveI18nMessageBundle,
  supportedUiLocales
} from "./index";

describe("UI locale configuration", () => {
  it("exposes the supported locale and repository mappings", () => {
    expect(supportedUiLocales).toEqual(["en", "ja-JP", "ko-KR", "zh-CN", "zh-TW"]);
    expect(DEFAULT_UI_LOCALE).toBe("en");
    expect(repoLocaleByUiLocale).toEqual({
      en: "en",
      "ja-JP": "ja",
      "ko-KR": "ko",
      "zh-CN": "zh-CN",
      "zh-TW": "zh-TW"
    });
    expect(Object.keys(repoLocaleByUiLocale)).toEqual(supportedUiLocales);
  });

  it("normalizes locale casing, separators, language fallbacks, and legacy aliases", () => {
    expect(normalizeUiLocale("en-US")).toBe("en");
    expect(normalizeUiLocale("en-GB")).toBe("en");
    expect(normalizeUiLocale("ja")).toBe("ja-JP");
    expect(normalizeUiLocale("zh")).toBe("zh-CN");
    expect(normalizeUiLocale("JA")).toBe("ja-JP");
    expect(normalizeUiLocale("ko")).toBe("ko-KR");
    expect(normalizeUiLocale("ko_kr")).toBe("ko-KR");
    expect(normalizeUiLocale("ZH_tw")).toBe("zh-TW");
    expect(normalizeUiLocale("yue")).toBe("zh-TW");
    expect(normalizeUiLocale("YUE_hk")).toBe("zh-TW");
    expect(normalizeUiLocale("fr-CA")).toBe("en");
    expect(normalizeUiLocale("PT_br")).toBe("en");
    expect(normalizeUiLocale("es-419", "zh-TW")).toBe("zh-TW");
    expect(normalizeUiLocale("ja-JP")).toBe("ja-JP");
    expect(normalizeUiLocale("unsupported")).toBe("en");
    expect(normalizeUiLocale(null, "zh-TW")).toBe("zh-TW");
  });

  it("uses left-to-right document direction for every locale", () => {
    for (const locale of supportedUiLocales) {
      expect(getUiLocaleDirection(locale)).toBe("ltr");
    }
    // No UI locale is right-to-left, so former right-to-left codes read as ltr too.
    expect(getUiLocaleDirection("ar")).toBe("ltr");
    expect(getUiLocaleDirection("he-IL")).toBe("ltr");
  });
});

describe("i18n bundle resolution", () => {
  it("returns the loaded bundle when loading succeeds", async () => {
    const bundle = { greeting: "Hello" };

    await expect(
      resolveI18nMessageBundle(async () => bundle, { greeting: "Fallback" })
    ).resolves.toBe(bundle);
  });

  it("returns fallback messages when loading rejects", async () => {
    const fallback = { greeting: "Fallback" };

    await expect(
      resolveI18nMessageBundle(async () => Promise.reject(new Error("offline")), fallback)
    ).resolves.toBe(fallback);
  });

  it("returns fallback messages when loading misses its deadline", async () => {
    vi.useFakeTimers();
    const fallback = { greeting: "Fallback" };
    const pendingBundle = new Promise<Record<string, string>>(() => {});

    const result = resolveI18nMessageBundle(() => pendingBundle, fallback, 25);
    await vi.advanceTimersByTimeAsync(25);

    await expect(result).resolves.toBe(fallback);
  });
});

const createRuntime = (messageLoadTimeoutMs: number, messageDownloadLimitMs?: number) =>
  createRemoteI18nRuntime({
    baseUrl: "https://example.test/",
    fallbackLocale: "en",
    messageLoadTimeoutMs,
    messageDownloadLimitMs,
    normalizeLocale: (locale) => locale,
    toRemoteLocale: (locale) => locale
  });

/** A fetcher whose first request stays open until `respond` or the abort signal ends it. */
const createSlowFetcher = () => {
  let respond: (messages: Record<string, string>) => void = () => {};
  let fail: (error: Error) => void = () => {};
  const fetcher = vi.fn((_input: string, init?: RequestInit) => {
    if (fetcher.mock.calls.length > 1) {
      return Promise.resolve(new Response(JSON.stringify({ home: "Accueil (retry)" })));
    }
    return new Promise<Response>((resolve, reject) => {
      respond = (messages) => resolve(new Response(JSON.stringify(messages)));
      fail = reject;
      init?.signal?.addEventListener("abort", () =>
        reject(new DOMException("Aborted", "AbortError"))
      );
    });
  });
  return {
    fetcher,
    respond: (messages: Record<string, string>) => respond(messages),
    fail: (error: Error) => fail(error)
  };
};

describe("remote message loading", () => {
  let unsubscribe: () => void = () => {};
  afterEach(() => unsubscribe());

  it("answers {} at the deadline, keeps downloading and announces the file once it arrives", async () => {
    vi.useFakeTimers();
    const { fetcher, respond } = createSlowFetcher();
    const late = vi.fn();
    unsubscribe = onLateI18nMessages(late);
    const runtime = createRuntime(25, 1_000);

    const first = runtime.loadMessages("fr", "common", fetcher);
    await vi.advanceTimersByTimeAsync(25);
    await expect(first).resolves.toEqual({});
    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
    expect(late).not.toHaveBeenCalled();

    respond({ home: "Accueil" });
    await vi.advanceTimersByTimeAsync(0);
    expect(late).toHaveBeenCalledTimes(1);
    await expect(runtime.loadMessages("fr", "common", fetcher)).resolves.toEqual({
      home: "Accueil"
    });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("lets a caller during the download wait for the same request", async () => {
    vi.useFakeTimers();
    const { fetcher, respond } = createSlowFetcher();
    const runtime = createRuntime(25, 1_000);

    void runtime.loadMessages("fr", "common", fetcher);
    await vi.advanceTimersByTimeAsync(25);
    const second = runtime.loadMessages("fr", "common", fetcher);
    respond({ home: "Accueil" });

    await expect(second).resolves.toEqual({ home: "Accueil" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("aborts at the download limit and evicts the file for a retry, announcing nothing", async () => {
    vi.useFakeTimers();
    const { fetcher } = createSlowFetcher();
    const late = vi.fn();
    unsubscribe = onLateI18nMessages(late);
    const runtime = createRuntime(25, 100);

    void runtime.loadMessages("fr", "common", fetcher);
    await vi.advanceTimersByTimeAsync(100);

    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    await expect(runtime.loadMessages("fr", "common", fetcher)).resolves.toEqual({
      home: "Accueil (retry)"
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(late).not.toHaveBeenCalled();
  });

  it("announces nothing when a late download fails, and retries on the next call", async () => {
    vi.useFakeTimers();
    const { fetcher, fail } = createSlowFetcher();
    const late = vi.fn();
    unsubscribe = onLateI18nMessages(late);
    const runtime = createRuntime(25, 1_000);

    await Promise.all([
      runtime.loadMessages("fr", "common", fetcher),
      vi.advanceTimersByTimeAsync(25)
    ]);
    fail(new Error("offline"));
    await vi.advanceTimersByTimeAsync(0);

    expect(late).not.toHaveBeenCalled();
    await expect(runtime.loadMessages("fr", "common", fetcher)).resolves.toEqual({
      home: "Accueil (retry)"
    });
  });

  it("answers {} when the fetcher throws, and retries on the next call", async () => {
    const fetcher = vi
      .fn<(input: string, init?: RequestInit) => Promise<Response>>()
      .mockImplementationOnce(() => {
        throw new TypeError("blocked");
      })
      .mockResolvedValueOnce(new Response(JSON.stringify({ home: "Accueil" })));
    const runtime = createRuntime(25, 1_000);

    await expect(runtime.loadMessages("fr", "common", fetcher)).resolves.toEqual({});
    await expect(runtime.loadMessages("fr", "common", fetcher)).resolves.toEqual({
      home: "Accueil"
    });
  });

  it("stops announcing to an unsubscribed listener", async () => {
    vi.useFakeTimers();
    const { fetcher, respond } = createSlowFetcher();
    const late = vi.fn();
    onLateI18nMessages(late)();
    const runtime = createRuntime(25, 1_000);

    void runtime.loadMessages("fr", "common", fetcher);
    await vi.advanceTimersByTimeAsync(25);
    respond({ home: "Accueil" });
    await vi.advanceTimersByTimeAsync(0);

    expect(late).not.toHaveBeenCalled();
  });

  it("deduplicates concurrent lookups for the same remote locale and namespace", async () => {
    let resolveResponse: ((response: Response) => void) | undefined;
    const fetcher = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveResponse = resolve;
        })
    );
    const runtime = createRuntime(100);

    const first = runtime.loadMessages("fr", "common", fetcher);
    const second = runtime.loadMessages("fr", "common", fetcher);

    expect(second).toBe(first);
    expect(fetcher).toHaveBeenCalledTimes(1);
    resolveResponse?.(new Response(JSON.stringify({ home: "Accueil" })));
    await expect(first).resolves.toEqual({ home: "Accueil" });
  });

  it("forwards request initialization to the default fetcher", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response(JSON.stringify({ home: "Accueil" })));
    const runtime = createRuntime(100);

    await expect(runtime.loadMessages("fr", "common")).resolves.toEqual({ home: "Accueil" });

    expect(fetchSpy).toHaveBeenCalledWith("https://example.test/fr/common.json", {
      signal: expect.any(AbortSignal)
    });
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("scoped loader with a shared namespace", () => {
  type Namespace = "shared" | "common";
  const localSourceMessagesByNamespace: Record<Namespace, Record<string, string>> = {
    shared: { "shared.action.close": "Close", "shared.shell.home": "Home" },
    common: { title: "Viewer" }
  };
  const remote: Record<string, Record<string, string>> = {
    "en:shared": { "shared.action.close": "Close (remote)", "shared.shell.home": "Home (remote)" },
    "ja:shared": { "shared.shell.home": "ホーム" },
    "en:common": {},
    "ja:common": { title: "ビューア" }
  };
  const createLoader = (alwaysMergedNamespaces?: readonly Namespace[]) => {
    const loadRemoteMessages = vi.fn(async (locale: string, namespace: Namespace) => ({
      ...remote[`${locale}:${namespace}`]
    }));
    const loader = createScopedI18nLoader<Namespace>({
      alwaysMergedNamespaces,
      commonNamespace: "common",
      fallbackLocale: "en",
      localSourceMessagesByNamespace,
      loadRemoteMessages,
      normalizeLocale: (locale) => locale,
      toRemoteLocale: (locale) => locale
    });
    return { loader, loadRemoteMessages };
  };

  it("layers bundled English, remote English, and the locale for the shared namespace", async () => {
    const { loader, loadRemoteMessages } = createLoader();

    await expect(loader.loadMessages("ja", "shared")).resolves.toEqual({
      "shared.action.close": "Close (remote)",
      "shared.shell.home": "ホーム"
    });
    expect(
      loadRemoteMessages.mock.calls.map(([locale, namespace]) => `${locale}:${namespace}`)
    ).toEqual(["ja:shared", "en:shared"]);
  });

  it("loads the shared namespace in the same parallel bundle", async () => {
    const { loader } = createLoader();

    await expect(loader.loadMessageBundle("ja", ["shared", "common"])).resolves.toMatchObject({
      "shared.shell.home": "ホーム",
      title: "ビューア"
    });
  });

  it("always merges the configured namespaces beneath the given messages", () => {
    expect(
      createLoader(["shared", "common"]).loader.mergeCommonMessages({ title: "Mine" })
    ).toEqual({
      "shared.action.close": "Close",
      "shared.shell.home": "Home",
      title: "Mine"
    });
    expect(createLoader().loader.mergeCommonMessages({})).toEqual(
      localSourceMessagesByNamespace.common
    );
  });
});
