import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const activeLocale = vi.hoisted(() => ({ value: null as string | null }));

vi.mock("#classic/i18n/runtime.js", () => ({
  getActivatedClassicLocale: () => activeLocale.value
}));

const {
  characterNameText,
  currentContentTransMode,
  lookupPageContentTranslation,
  pageContentTransText,
  readStoredContentTransMode,
  resetContentTranslationState,
  saveContentTransMode,
  setContentTranslationFetcher
} = await import("./content-translation.svelte.js");

const STORAGE_KEY = "classic_content_trans_mode";

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** Serves `<language>/<namespace>.json` from `files`; a missing entry answers 404. */
const serveFiles = (files: Record<string, unknown>) => {
  const fetcher = vi.fn(async (input: RequestInfo | URL) => {
    const path = new URL(String(input)).pathname.slice(1).replace(/\.json$/, "");
    return path in files
      ? new Response(JSON.stringify(files[path]), { status: 200 })
      : new Response("", { status: 404 });
  });
  setContentTranslationFetcher(fetcher as unknown as typeof fetch);
  return fetcher;
};

describe("story content translation", () => {
  beforeEach(() => {
    resetContentTranslationState();
    localStorage.clear();
    activeLocale.value = null;
  });

  afterEach(() => {
    setContentTranslationFetcher(null);
    vi.restoreAllMocks();
  });

  describe("mode", () => {
    it("reads a saved mode and ignores an unknown one", () => {
      expect(readStoredContentTransMode()).toBeNull();
      localStorage.setItem(STORAGE_KEY, "translated");
      expect(readStoredContentTransMode()).toBe("translated");
      localStorage.setItem(STORAGE_KEY, "loud");
      expect(readStoredContentTransMode()).toBeNull();
    });

    it("reads no mode when storage is unavailable", () => {
      vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
        throw new Error("denied");
      });
      expect(readStoredContentTransMode()).toBeNull();
    });

    it("renders the default mode first and the saved mode after hydration", async () => {
      localStorage.setItem(STORAGE_KEY, "original");
      expect(currentContentTransMode()).toBe("both");
      await flush();
      expect(currentContentTransMode()).toBe("original");
    });

    it("keeps the default mode when nothing is saved", async () => {
      expect(currentContentTransMode()).toBe("both");
      await flush();
      expect(currentContentTransMode()).toBe("both");
    });

    it("does not let the saved mode replace one chosen meanwhile", async () => {
      localStorage.setItem(STORAGE_KEY, "original");
      currentContentTransMode();
      saveContentTransMode("translated");
      await flush();
      expect(currentContentTransMode()).toBe("translated");
      expect(localStorage.getItem(STORAGE_KEY)).toBe("translated");
    });

    it("applies a chosen mode even when storage is unavailable", () => {
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("denied");
      });
      saveContentTransMode("original");
      expect(currentContentTransMode()).toBe("original");
    });
  });

  describe("lookups", () => {
    it("loads nothing without a fetcher", () => {
      expect(lookupPageContentTranslation("event_name:1")).toBeUndefined();
    });

    it("is undefined while loading, then reads the English file", async () => {
      const fetcher = serveFiles({ "en/event_name": { "1": "Translated" } });
      expect(lookupPageContentTranslation("event_name:1")).toBeUndefined();
      await flush();
      expect(lookupPageContentTranslation("event_name:1")).toBe("Translated");
      expect(pageContentTransText("event_name:1", "Original")).toBe("Original | Translated");
      // Each file is requested once.
      expect(fetcher).toHaveBeenCalledTimes(2);
    });

    it("falls back to the Japanese file and is null when no loaded file has the key", async () => {
      serveFiles({ "en/event_name": {}, "ja/event_name": { "2": "日本語" } });
      lookupPageContentTranslation("event_name:2");
      await flush();
      expect(lookupPageContentTranslation("event_name:2")).toBe("日本語");
      expect(lookupPageContentTranslation("event_name:3")).toBeNull();
    });

    it("reads only the Japanese file for a Japanese page", async () => {
      activeLocale.value = "ja";
      const fetcher = serveFiles({ "ja/event_name": { "1": "イベント" } });
      lookupPageContentTranslation("event_name:1");
      await flush();
      expect(lookupPageContentTranslation("event_name:1")).toBe("イベント");
      expect(fetcher).toHaveBeenCalledTimes(1);
    });

    it("stays undefined when no file of the namespace could be read", async () => {
      setContentTranslationFetcher(
        vi.fn(async () => new Response("", { status: 500 })) as unknown as typeof fetch
      );
      lookupPageContentTranslation("event_name:1");
      await flush();
      expect(lookupPageContentTranslation("event_name:1")).toBeUndefined();
    });

    it("ignores a key without a namespace", () => {
      const fetcher = serveFiles({});
      expect(lookupPageContentTranslation("plain")).toBeUndefined();
      expect(lookupPageContentTranslation(":key")).toBeUndefined();
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("looks nothing up in mode original", () => {
      const fetcher = serveFiles({});
      saveContentTransMode("original");
      expect(lookupPageContentTranslation("event_name:1")).toBeUndefined();
      expect(pageContentTransText("event_name:1", "Original")).toBe("Original");
      expect(fetcher).not.toHaveBeenCalled();
    });

    it("reads a dotted key as a path", async () => {
      serveFiles({ "en/character_name": { "1": { givenName: "Ichika", firstName: "Hoshino" } } });
      lookupPageContentTranslation("character_name:1.givenName");
      await flush();
      expect(lookupPageContentTranslation("character_name:1.givenName")).toBe("Ichika");
    });
  });

  describe("characterNameText", () => {
    it("keeps the original without a character id", () => {
      expect(characterNameText(null, "一歌")).toBe("一歌");
      expect(characterNameText(undefined, "一歌")).toBe("一歌");
    });

    it("composes the translated name in the order the language uses", async () => {
      serveFiles({ "en/character_name": { "1": { firstName: "Hoshino", givenName: "Ichika" } } });
      characterNameText(1, "星乃 一歌");
      await flush();
      expect(characterNameText(1, "星乃 一歌")).toBe("星乃 一歌 | Ichika Hoshino");
      saveContentTransMode("translated");
      expect(characterNameText(1, "星乃 一歌")).toBe("Ichika Hoshino");
    });
  });
});
