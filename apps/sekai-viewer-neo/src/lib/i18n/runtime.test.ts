import { afterEach, describe, expect, it, vi } from "vitest";

const env = vi.hoisted(() => ({ base: "https://i18n.test/dict/" as string | undefined }));
vi.mock("$app/env/public", () => ({
  get PUBLIC_SEKAI_I18N_BASE_URL() {
    return env.base;
  }
}));
vi.mock("$app/env", () => ({ browser: false, dev: false }));

import commonSource from "@platform/i18n-source/sekai-viewer-neo/common.json";
import eventSource from "@platform/i18n-source/sekai-viewer-neo/event.json";
import sharedSource from "@platform/i18n-source/shared/shared.json";
import {
  createNeoText,
  getI18nBaseUrl,
  getLocalI18nMessages,
  layoutI18nNamespaces,
  loadI18nMessageBundle,
  neoI18nNamespaces,
  toRemoteNamespace
} from "./runtime.js";

const firstKey = (messages: Record<string, string>): string => Object.keys(messages)[0] ?? "";

const remote = (files: Record<string, unknown>) => {
  const urls: string[] = [];
  const fetcher = vi.fn(async (input: string | URL | Request) => {
    const url = String(input);
    urls.push(url);
    const body = files[url];
    return body === undefined
      ? new Response("missing", { status: 404 })
      : new Response(JSON.stringify(body), { status: 200 });
  });
  return { fetcher: fetcher as unknown as typeof globalThis.fetch, urls };
};

afterEach(() => {
  env.base = "https://i18n.test/dict/";
});

describe("getI18nBaseUrl", () => {
  it("drops trailing slashes and surrounding spaces", () => {
    env.base = "  https://cdn.test/i18n//  ";
    expect(getI18nBaseUrl()).toBe("https://cdn.test/i18n");
  });

  it.each([undefined, "", "   "])("falls back to the public dictionary for %j", (value) => {
    env.base = value;
    expect(getI18nBaseUrl()).toBe("https://sekai-world.github.io/sekai-i18n-reborn");
  });
});

describe("toRemoteNamespace", () => {
  it("puts Neo's namespaces under sekai-viewer-neo and the shared one under shared", () => {
    expect(toRemoteNamespace("shared")).toBe("shared/shared");
    expect(toRemoteNamespace("event")).toBe("sekai-viewer-neo/event");
    expect(toRemoteNamespace("common")).toBe("sekai-viewer-neo/common");
  });

  it("names a file for every namespace the layout loads", () => {
    expect(layoutI18nNamespaces).toBe(neoI18nNamespaces);
    expect(new Set(layoutI18nNamespaces.map(toRemoteNamespace)).size).toBe(
      layoutI18nNamespaces.length
    );
  });
});

describe("getLocalI18nMessages", () => {
  it("merges the bundled English of the namespaces asked for", () => {
    const messages = getLocalI18nMessages(["common", "event"]);
    expect(messages).toMatchObject(commonSource);
    expect(messages).toMatchObject(eventSource);
    expect(messages).not.toHaveProperty(firstKey(sharedSource));
  });

  it("is empty for no namespace", () => {
    expect(getLocalI18nMessages([])).toEqual({});
  });
});

describe("loadI18nMessageBundle", () => {
  it("serves English from the bundled files without a request", async () => {
    const { fetcher } = remote({});
    const bundle = await loadI18nMessageBundle("en", ["shared", "common"], fetcher);
    expect(bundle).toMatchObject({ ...sharedSource, ...commonSource });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("treats an unsupported locale as English", async () => {
    const { fetcher } = remote({});
    const bundle = await loadI18nMessageBundle("xx-YY", ["common"], fetcher);
    expect(bundle).toMatchObject(commonSource);
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("downloads a visitor's language from the repo locale directory over the English", async () => {
    const key = firstKey(commonSource);
    const eventKey = firstKey(eventSource);
    const { fetcher, urls } = remote({
      "https://i18n.test/dict/ja/sekai-viewer-neo/common.json": { [key]: "日本語", ignored: 3 },
      "https://i18n.test/dict/ja/shared/shared.json": { translated: "はい" }
    });
    const bundle = await loadI18nMessageBundle("ja-JP", ["shared", "common", "event"], fetcher);
    expect(bundle[key]).toBe("日本語");
    expect(bundle.translated).toBe("はい");
    // A namespace missing from the dictionary host keeps its English.
    expect(bundle[eventKey]).toBe((eventSource as Record<string, string>)[eventKey]);
    expect(bundle).not.toHaveProperty("ignored");
    expect([...urls].sort()).toEqual([
      "https://i18n.test/dict/ja/sekai-viewer-neo/common.json",
      "https://i18n.test/dict/ja/sekai-viewer-neo/event.json",
      "https://i18n.test/dict/ja/shared/shared.json"
    ]);
  });

  it("keeps the English when the download fails", async () => {
    const { fetcher } = remote({});
    const bundle = await loadI18nMessageBundle("zh-CN", ["common"], fetcher);
    expect(bundle).toMatchObject(commonSource);
  });
});

describe("createNeoText", () => {
  it("looks a key up in the messages and falls back to the key or the given text", () => {
    const text = createNeoText("ja-JP", { greeting: "こんにちは" });
    expect(text.locale).toBe("ja-JP");
    expect(text.t("greeting")).toBe("こんにちは");
    expect(text.t("missing.key")).toBe("missing.key");
    expect(text.t("missing.key", "Fallback")).toBe("Fallback");
  });

  it("formats ICU messages in the locale, falling back to the bundled English", () => {
    const text = createNeoText("en", {
      "count.items": "{count, plural, one {# item} other {# items}}"
    });
    expect(text.f("count.items", { count: 1 })).toBe("1 item");
    expect(text.f("count.items", { count: 3 })).toBe("3 items");
  });
});
