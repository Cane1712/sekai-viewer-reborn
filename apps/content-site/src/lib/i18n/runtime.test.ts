import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createRemoteI18nRuntime } from "@platform/i18n-runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import sharedMessages from "@platform/i18n-source/shared/shared.json";
import { getLocalI18nMessages, loadI18nMessages } from "./runtime";

describe("loadI18nMessages", () => {
  it("resolves English from the bundled source without a remote fetch", async () => {
    const fetcher = vi.fn(() =>
      Promise.resolve(Response.json({ "navigation.characters": "Characters (remote)" }))
    );

    const messages = await loadI18nMessages("en", "common", fetcher as unknown as typeof fetch);

    expect(messages["navigation.characters"]).toBe(
      getLocalI18nMessages(["common"])["navigation.characters"]
    );
    expect(fetcher).not.toHaveBeenCalled();
  });
});

describe("shared catalogue", () => {
  // The runtime caches dictionaries per module instance, so each test loads a fresh copy.
  const importRuntime = async () => {
    vi.resetModules();
    return import("./runtime");
  };
  const sharedFetcher = () =>
    vi.fn((input: string) => {
      if (input.endsWith("/ja/shared/shared.json")) {
        return Promise.resolve(Response.json({ "shared.shell.home": "ホーム" }));
      }
      if (input.endsWith("/en/shared/shared.json")) {
        return Promise.resolve(
          Response.json({ "shared.shell.home": "Start", "shared.action.close": "Done" })
        );
      }
      return Promise.resolve(new Response("Not found", { status: 404 }));
    });
  const requested = (fetcher: ReturnType<typeof sharedFetcher>) =>
    fetcher.mock.calls.map(([url]) => new URL(url).pathname.replace(/^.*?\/(?=[a-z]{2}\/)/, "/"));

  it("loads shared/shared.json for the locale over the bundled English", async () => {
    const { loadI18nMessages } = await importRuntime();
    const fetcher = sharedFetcher();

    const messages = await loadI18nMessages("ja", "shared", fetcher as unknown as typeof fetch);

    expect(requested(fetcher)).toEqual(["/ja/shared/shared.json"]);
    expect(messages["shared.shell.home"]).toBe("ホーム");
    expect(messages["shared.action.close"]).toBe(sharedMessages["shared.action.close"]);
    expect(messages["shared.settings.title"]).toBe(sharedMessages["shared.settings.title"]);
  });

  it("joins the parallel bundle fetch without shadowing app keys", async () => {
    const { getLocalI18nMessages, loadI18nMessageBundle } = await importRuntime();
    const fetcher = sharedFetcher();

    const messages = await loadI18nMessageBundle(
      "ja",
      ["shared", "common"],
      fetcher as unknown as typeof fetch
    );

    expect(requested(fetcher).sort()).toEqual(["/ja/common.json", "/ja/shared/shared.json"]);
    expect(messages["shared.shell.home"]).toBe("ホーム");
    expect(messages.breadcrumbLabel).toBe(getLocalI18nMessages(["common"]).breadcrumbLabel);
  });

  it("always includes the bundled shared English in local and streaming fallbacks", async () => {
    const { getLocalI18nMessages, resolveStreamingMessages, tCommon } = await importRuntime();

    expect(getLocalI18nMessages(["event"])["shared.game.rarity"]).toBe("Rarity");
    expect(resolveStreamingMessages(new Promise(() => {}), ["common"])["shared.action.close"]).toBe(
      "Close"
    );
    expect(tCommon("en", "shared.action.close")).toBe("Close");
  });

  it("falls back to the bundled shared English in a bundle when the remote 404s", async () => {
    const { loadI18nMessageBundle } = await importRuntime();
    const fetcher = vi.fn(() => Promise.resolve(new Response("Not found", { status: 404 })));

    const messages = await loadI18nMessageBundle(
      "ja",
      ["shared", "server"],
      fetcher as unknown as typeof fetch
    );
    expect(messages["shared.game.eventType.marathon"]).toBe(
      sharedMessages["shared.game.eventType.marathon"]
    );
    expect(requested(fetcher as never).sort()).toEqual([
      "/ja/server.json",
      "/ja/shared/shared.json"
    ]);
  });
});

afterEach(() => {
  vi.useRealTimers();
});

describe("remote message cache deadlines", () => {
  it("evicts a lookup that passes the download limit so a later request can succeed", async () => {
    vi.useFakeTimers();
    let calls = 0;
    const runtime = createRemoteI18nRuntime({
      baseUrl: "https://example.test",
      fallbackLocale: "en",
      messageLoadTimeoutMs: 25,
      messageDownloadLimitMs: 100,
      normalizeLocale: (locale) => locale,
      toRemoteLocale: (locale) => locale
    });
    const fetcher = vi.fn((_input: string, init?: RequestInit) => {
      calls += 1;
      if (calls === 1) {
        return new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(new DOMException("Aborted", "AbortError"))
          );
        });
      }
      return Promise.resolve(new Response(JSON.stringify({ home: "Accueil" }), { status: 200 }));
    });

    const first = runtime.loadMessages("fr", "common", fetcher);
    await vi.advanceTimersByTimeAsync(25);
    await expect(first).resolves.toEqual({});
    // Past the first-paint deadline the request keeps going; the download limit aborts it.
    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(false);
    await vi.advanceTimersByTimeAsync(75);
    expect(fetcher.mock.calls[0]?.[1]?.signal?.aborted).toBe(true);
    await expect(runtime.loadMessages("fr", "common", fetcher)).resolves.toEqual({
      home: "Accueil"
    });
    expect(fetcher).toHaveBeenCalledTimes(2);
  });

  it("deduplicates concurrent lookups for the same locale and namespace", async () => {
    let resolveResponse: ((response: Response) => void) | undefined;
    const runtime = createRemoteI18nRuntime({
      baseUrl: "https://example.test",
      fallbackLocale: "en",
      messageLoadTimeoutMs: 100,
      normalizeLocale: (locale) => locale,
      toRemoteLocale: (locale) => locale
    });
    const fetcher = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          resolveResponse = resolve;
        })
    );

    const first = runtime.loadMessages("fr", "common", fetcher);
    const second = runtime.loadMessages("fr", "common", fetcher);
    expect(first).toBe(second);
    resolveResponse?.(new Response(JSON.stringify({ home: "Accueil" }), { status: 200 }));
    await expect(first).resolves.toEqual({ home: "Accueil" });
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});

describe("character loader i18n contract", () => {
  it("lets both character loaders inherit the resolved root layout messages", async () => {
    const routesDirectory = resolve(process.cwd(), "src/routes");
    const loaders = await Promise.all(
      ["characters/[region]/+page.server.ts", "character/[region]/[id]/+page.server.ts"].map(
        (path) => readFile(resolve(routesDirectory, path), "utf8")
      )
    );

    for (const source of loaders) {
      expect(source).not.toContain("i18nMessages");
      expect(source).not.toContain("loadI18nMessageBundle");
      expect(source).not.toContain("UI_LOCALE_COOKIE_NAME");
    }
  });
});
