// The classic dictionary of a page: Reborn's messages of the page's app in the visitor's language,
// then classic English, then the classic translation. Each test loads a fresh copy of the
// modules, so Reborn's dictionary caches and the activated locale start empty.
import type { I18nFetcher } from "@platform/i18n-runtime";
import toolsTracker from "@platform/i18n-source/tools-site/tracker.json";
import { beforeEach, describe, expect, it, vi } from "vitest";

const I18N_BASE = "https://sekai-world.github.io/sekai-i18n-reborn";

const freshRuntime = () => import("./runtime");

/** Answers each dictionary file with the messages given for its URL, others with `{}`. */
const createFetcher = (files: Record<string, Record<string, string>> = {}) =>
  vi.fn<I18nFetcher>(async (input) => {
    return new Response(JSON.stringify(files[input] ?? {}), {
      headers: { "content-type": "application/json" }
    });
  });

beforeEach(() => {
  vi.resetModules();
});

describe("getEnglishMessages", () => {
  it("puts the classic strings of the page's namespaces over Reborn's English", async () => {
    const { getEnglishMessages } = await freshRuntime();
    const english = getEnglishMessages("/card/jp/4");
    expect(english["card.applyEventFilter"]).toBeTruthy();
    expect(english["shared.nav.about"]).toBeTruthy();
    expect(english["tracker.classic.eventName"]).toBeUndefined();
  });

  it("adds the tools app's English on a tools page", async () => {
    const { getEnglishMessages } = await freshRuntime();
    const english = getEnglishMessages("/tracker/jp");
    expect(english["tracker.classic.eventName"]).toBe("Event Name");
    expect(english).toMatchObject(toolsTracker);
  });

  it("adds the media lab app's English on a media lab page", async () => {
    const { getEnglishMessages } = await freshRuntime();
    const { localSourceMessagesByNamespace } =
      await import("#media-lab/lib/i18n/source-messages.js");
    const english = getEnglishMessages("/live2d");
    for (const [key, value] of Object.entries(localSourceMessagesByNamespace.live2d ?? {})) {
      expect(english[key]).toBe(value);
    }
  });
});

describe("loadClassicMessageBundle", () => {
  it("loads a content page's Reborn dictionaries and the classic translation", async () => {
    const { loadClassicMessageBundle } = await freshRuntime();
    const fetcher = createFetcher({
      [`${I18N_BASE}/ja/card.json`]: { "card.remote.probe": "カード（リモート）" }
    });
    const messages = await loadClassicMessageBundle("ja-JP", "/card/jp/4", fetcher);
    expect(fetcher).toHaveBeenCalledWith(`${I18N_BASE}/ja/card.json`, expect.anything());
    expect(fetcher.mock.calls.map(([url]) => url)).not.toContainEqual(
      expect.stringContaining("/tools-site/")
    );
    expect(messages["card.remote.probe"]).toBe("カード（リモート）");
    expect(messages["card.applyEventFilter"]).toBe("イベントボーナスを適用する");
  });

  it("adds the tools app's dictionaries on a tools page", async () => {
    const { loadClassicMessageBundle } = await freshRuntime();
    const fetcher = createFetcher({
      [`${I18N_BASE}/ko/tools-site/tracker.json`]: { "tracker.remote.probe": "트래커" }
    });
    const messages = await loadClassicMessageBundle("ko-KR", "/tracker/jp", fetcher);
    expect(messages["tracker.remote.probe"]).toBe("트래커");
    expect(messages["tracker.classic.alreadyEnded"]).toBe("현재 이벤트는 종료되었습니다");
  });

  it("adds the media lab app's dictionaries on a media lab page", async () => {
    const { loadClassicMessageBundle } = await freshRuntime();
    const fetcher = createFetcher({
      [`${I18N_BASE}/zh-TW/media-lab-site/live2d.json`]: { "live2d.remote.probe": "模型" }
    });
    const messages = await loadClassicMessageBundle("zh-TW", "/live2d", fetcher);
    expect(fetcher.mock.calls.map(([url]) => url)).toContainEqual(
      expect.stringContaining("/media-lab-site/")
    );
    expect(messages["live2d.remote.probe"]).toBe("模型");
    expect(messages["l2d.apply"]).toBe("使用");
  });

  it("uses Reborn's bundled English for a language Reborn does not have", async () => {
    const { getEnglishMessages, loadClassicMessageBundle } = await freshRuntime();
    const fetcher = createFetcher();
    const messages = await loadClassicMessageBundle("de", "/card/jp/4", fetcher);
    expect(fetcher).not.toHaveBeenCalled();
    expect(messages["shared.nav.about"]).toBe("Info-Abschnitt");
    // A key the German files lack keeps the classic English.
    expect(messages["card.documentTitle"]).toBe(
      getEnglishMessages("/card/jp/4")["card.documentTitle"]
    );
  });
});

describe("the activated locale", () => {
  it("is unset until the root layout activates one", async () => {
    const { activateClassicLocale, getActivatedClassicLocale } = await freshRuntime();
    expect(getActivatedClassicLocale()).toBeNull();
    activateClassicLocale("ko-KR");
    expect(getActivatedClassicLocale()).toBe("ko-KR");
  });
});

describe("loadClassicUiText", () => {
  it("renders English on the server whatever the activated locale", async () => {
    const { activateClassicLocale, getEnglishMessages, loadClassicUiText } = await freshRuntime();
    activateClassicLocale("ja-JP");
    const fetcher = createFetcher();
    const text = await loadClassicUiText(false, "/card/jp/4", fetcher);
    expect(text).toEqual({ uiLocale: "en", i18nMessages: getEnglishMessages("/card/jp/4") });
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("renders English in the browser before a locale is activated", async () => {
    const { loadClassicUiText } = await freshRuntime();
    expect((await loadClassicUiText(true, "/card/jp/4", createFetcher())).uiLocale).toBe("en");
  });

  it("loads the activated locale's dictionary in the browser", async () => {
    const { activateClassicLocale, loadClassicUiText } = await freshRuntime();
    activateClassicLocale("zh-CN");
    const text = await loadClassicUiText(true, "/card/jp/4", createFetcher());
    expect(text.uiLocale).toBe("zh-CN");
    expect(text.i18nMessages["card.applyEventFilter"]).toBe("应用活动加成");
  });

  it("drops a dictionary for a locale the visitor left while it loaded", async () => {
    const { activateClassicLocale, getEnglishMessages, loadClassicUiText } = await freshRuntime();
    activateClassicLocale("zh-CN");
    const loading = loadClassicUiText(true, "/card/jp/4", createFetcher());
    activateClassicLocale("en");
    expect(await loading).toEqual({
      uiLocale: "en",
      i18nMessages: getEnglishMessages("/card/jp/4")
    });
  });
});

describe("createClassicTranslator", () => {
  it("returns the message, else the fallback, else the key", async () => {
    const { createClassicTranslator } = await freshRuntime();
    const t = createClassicTranslator({ "a.key": "Message" });
    expect(t("a.key", "Fallback")).toBe("Message");
    expect(t("b.key", "Fallback")).toBe("Fallback");
    expect(t("b.key")).toBe("b.key");
  });
});

describe("createClassicFormatter", () => {
  it("formats plurals of a translated message in the locale", async () => {
    const { createClassicFormatter, createClassicTranslator } = await freshRuntime();
    const format = createClassicFormatter(
      "de",
      createClassicTranslator({
        "music.detail.vocal": "{count, plural, one {Gesang} other {# Gesänge}}"
      })
    );
    expect(format("music.detail.vocal", { count: 1 })).toBe("Gesang");
    expect(format("music.detail.vocal", { count: 3 })).toBe("3 Gesänge");
  });

  it("falls back to the classic English source for a translation it cannot format", async () => {
    const { createClassicFormatter, createClassicTranslator } = await freshRuntime();
    const format = createClassicFormatter(
      "de",
      createClassicTranslator({ "music.detail.vocal": "{count, plural, one {Gesang}" })
    );
    expect(format("music.detail.vocal", { count: 2 })).toBe("Vocals");
  });
});
