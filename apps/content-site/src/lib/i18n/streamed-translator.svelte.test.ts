import { flushSync } from "svelte";
import { describe, expect, it } from "vitest";
import { createStreamedTranslator } from "./streamed-translator.svelte";

const flush = async (): Promise<void> => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  flushSync();
};

describe("createStreamedTranslator", () => {
  it("uses the local source messages until the streamed bundle resolves", async () => {
    let resolveBundle: (messages: Record<string, string>) => void = () => {};
    const source = $state({
      uiLocale: "en",
      i18nMessages: new Promise<Record<string, string>>((resolve) => (resolveBundle = resolve)) as
        Record<string, string> | Promise<Record<string, string>>
    });
    let i18n: ReturnType<typeof createStreamedTranslator> | null = null;
    const cleanup = $effect.root(() => {
      i18n = createStreamedTranslator(() => source, ["common", "mysekai"]);
    });
    flushSync();

    expect(i18n!.t("navigation.mysekaiFixtures")).toBe("Furniture");

    resolveBundle({ "navigation.mysekaiFixtures": "Meubles" });
    await flush();
    expect(i18n!.t("navigation.mysekaiFixtures")).toBe("Meubles");

    // A new streamed bundle falls back to the source messages again until it resolves.
    source.i18nMessages = Promise.reject(new Error("offline"));
    await flush();
    expect(i18n!.t("navigation.mysekaiFixtures")).toBe("Furniture");

    cleanup();
  });

  it("reads an already resolved bundle", async () => {
    const source = { uiLocale: "en", i18nMessages: { "mysekai.all": "Everything" } };
    let i18n: ReturnType<typeof createStreamedTranslator> | null = null;
    const cleanup = $effect.root(() => {
      i18n = createStreamedTranslator(() => source, ["mysekai"]);
    });
    await flush();

    expect(i18n!.t("mysekai.all")).toBe("Everything");
    cleanup();
  });

  it("formats English plural sources and legacy plain translations", async () => {
    let resolveBundle: (messages: Record<string, string>) => void = () => {};
    const source = $state({
      uiLocale: "en",
      i18nMessages: new Promise<Record<string, string>>((resolve) => (resolveBundle = resolve)) as
        Record<string, string> | Promise<Record<string, string>>
    });
    let i18n: ReturnType<typeof createStreamedTranslator> | null = null;
    const cleanup = $effect.root(() => {
      i18n = createStreamedTranslator(() => source, ["common", "comic"]);
    });
    flushSync();

    expect(i18n!.tf("comic.count", { count: 0 })).toBe("0 comics");
    expect(i18n!.tf("comic.count", { count: 1 })).toBe("1 comic");
    expect(i18n!.tf("comic.count", { count: 1200 })).toBe("1,200 comics");

    // A translation made before the source became a plural still renders.
    source.uiLocale = "ja-JP";
    resolveBundle({ "comic.count": "{count}件" });
    await flush();
    expect(i18n!.tf("comic.count", { count: 1 })).toBe("1件");
    expect(i18n!.tf("comic.count", { count: 1200 })).toBe("1,200件");

    // A translation that does not parse falls back to the bundled English source.
    source.uiLocale = "ko-KR";
    source.i18nMessages = { "comic.count": "{count, plural, one {# BD} other {jusqu'# BD}}" };
    await flush();
    expect(i18n!.tf("comic.count", { count: 2 })).toBe("2 comics");

    cleanup();
  });
});
