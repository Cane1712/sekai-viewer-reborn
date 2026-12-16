// Holds the classic text layer together: classic strings never shadow Reborn's English, every
// literal key the classic sources use and every drawer label exists, and the inline head script
// picks the same language as `matchClassicLocale`.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { runInNewContext } from "node:vm";
import { classicNavLabelKeys } from "@platform/ui-classic";
import { localSourceMessagesByNamespace } from "#content/lib/i18n/source-messages.js";
import { localSourceMessagesByNamespace as mediaLabSourceMessagesByNamespace } from "#media-lab/lib/i18n/source-messages.js";
import toolsCommon from "@platform/i18n-source/tools-site/common.json";
import toolsMusicRecommender from "@platform/i18n-source/tools-site/music-recommender.json";
import toolsServer from "@platform/i18n-source/tools-site/server.json";
import toolsTracker from "@platform/i18n-source/tools-site/tracker.json";
import { onLateI18nMessages } from "@platform/i18n-runtime";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createClassicHeadScript } from "./head-script";
import { isClassicLocale, listOfferedLocales, matchClassicLocale, rebornLocales } from "./locales";
import {
  announceLateArrival,
  classicEnglishByNamespace,
  getClassicRouteNamespaces,
  loadClassicTranslations,
  offeredClassicLocales,
  translatedClassicLocales
} from "./messages";
import { getEnglishMessages } from "./runtime";

const srcDir = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

// The three Reborn apps' English.
const rebornEnglish: Record<string, string> = Object.assign(
  {},
  ...Object.values(localSourceMessagesByNamespace),
  toolsCommon,
  toolsMusicRecommender,
  toolsServer,
  toolsTracker,
  ...Object.values(mediaLabSourceMessagesByNamespace)
);
const classicEnglish: Record<string, string> = Object.assign(
  {},
  ...Object.values(classicEnglishByNamespace)
);

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir).flatMap((entry) => {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) return entry === "test" ? [] : sourceFiles(path);
    return /\.(svelte|ts)$/.test(entry) && !entry.includes(".test.") ? [path] : [];
  });

// `t("key")`, `t('key')` and `tf("key", ...)` with a literal key; computed keys are not checked.
const LITERAL_KEY = /\bt[f]?\(\s*["']([A-Za-z][\w.-]*)["']/g;

describe("classic strings", () => {
  it("do not redefine a key Reborn's English already has", () => {
    const shadowed = Object.keys(classicEnglish).filter((key) => key in rebornEnglish);
    expect(shadowed, "remove these from src/lib/i18n/en").toEqual([]);
  });

  it("cover every literal key the classic sources use", () => {
    const missing = new Set<string>();
    for (const file of sourceFiles(srcDir)) {
      for (const match of readFileSync(file, "utf8").matchAll(LITERAL_KEY)) {
        const key = match[1]!;
        if (!(key in rebornEnglish) && !(key in classicEnglish)) {
          missing.add(`${key} (${file.slice(srcDir.length + 1)})`);
        }
      }
    }
    expect([...missing], "add these to src/lib/i18n/en/<namespace>.json").toEqual([]);
  });

  // The drawer is on every page, so its labels belong in `shared`, which every route loads.
  it("cover every label of the drawer in the shared namespace", () => {
    const shared = classicEnglishByNamespace.shared ?? {};
    const missing = classicNavLabelKeys.filter((key) => !(key in shared));
    expect(missing, "add these to src/lib/i18n/en/shared.json").toEqual([]);
  });

  it("load shared and common everywhere and a route's own namespaces on it", () => {
    expect(getClassicRouteNamespaces("/settings")).toEqual(
      expect.arrayContaining(["shared", "common"])
    );
    expect(getClassicRouteNamespaces("/card/jp/4")).toContain("card");
    const english = getEnglishMessages("/card/jp/4");
    expect(english["shared.nav.drawerTitle"]).toBeTruthy();
  });

  it("load a tools or media lab page's own Reborn and classic namespaces", () => {
    expect(getClassicRouteNamespaces("/event_calc")).toEqual(
      expect.arrayContaining(["shared", "common", "tracker", "event-calc", "team-builder"])
    );
    expect(getClassicRouteNamespaces("/storyreader/eventStory")).toContain("story-reader");
    expect(getClassicRouteNamespaces("/card/jp/4")).not.toContain("story-reader");
    expect(getEnglishMessages("/tracker/jp")).toMatchObject({
      ...toolsTracker,
      "updates.deployment.title":
        localSourceMessagesByNamespace.common?.["updates.deployment.title"]
    });
    const mediaLabEnglish = getEnglishMessages("/live2d");
    for (const [key, value] of Object.entries(mediaLabSourceMessagesByNamespace.live2d ?? {})) {
      expect(mediaLabEnglish[key]).toBe(value);
    }
  });
});

describe("offered languages", () => {
  it("always include Reborn's, and add classic languages that have translations", () => {
    expect(listOfferedLocales([])).toEqual(expect.arrayContaining([...rebornLocales]));
    expect(listOfferedLocales(["de"])).toContain("de");
    expect(listOfferedLocales([])).not.toContain("de");
  });
});

describe("the head script", () => {
  const runHeadScript = (cookie: string, languages: readonly string[]): string => {
    const html = createClassicHeadScript("/");
    const code = html.replace(/^<script>\n?/, "").replace(/\n?<\/script>$/, "");
    const attributes = new Map<string, string>();
    const root = {
      lang: "en",
      setAttribute: (name: string, value: string) => attributes.set(name, value),
      removeAttribute: (name: string) => attributes.delete(name)
    };
    runInNewContext(code, {
      document: {
        documentElement: root,
        cookie,
        baseURI: "https://example.test/",
        head: { appendChild: () => undefined },
        createElement: () => ({ setAttribute: () => undefined })
      },
      navigator: { languages },
      setTimeout: () => 0,
      URL
    });
    return root.lang;
  };

  const offered = offeredClassicLocales;
  const cases: [string, readonly string[]][] = [
    ["", ["ja"]],
    ["", ["zh-HK"]],
    ["", ["zh-Hans-TW"]],
    ["", ["de-DE", "ko"]],
    ["sekai_ui_locale=ko-KR", ["ja"]],
    ["sekai_ui_locale=fr", ["zh-TW"]],
    ["", []]
  ];

  it.each(cases)(
    "picks what matchClassicLocale picks (cookie %j, languages %j)",
    (cookie, langs) => {
      const saved = /sekai_ui_locale=([^;]*)/.exec(cookie)?.[1];
      const expected =
        [saved, ...langs].map((tag) => matchClassicLocale(tag, offered)).find(Boolean) ?? "en";
      expect(runHeadScript(cookie, langs)).toBe(expected);
    }
  );
});

describe("classic translations", () => {
  const translationsDir = join(dirname(fileURLToPath(import.meta.url)), "translations");
  const translationFiles = readdirSync(translationsDir).flatMap((locale) =>
    readdirSync(join(translationsDir, locale)).map((file) => ({
      locale,
      namespace: file.replace(/\.json$/, ""),
      messages: JSON.parse(readFileSync(join(translationsDir, locale, file), "utf8")) as Record<
        string,
        string
      >
    }))
  );
  // Argument names, typed ones as `count:plural`, with the arguments inside plural and select
  // branches; branch text does not count.
  const argumentsOf = (message: string): string => {
    const found = new Set<string>();
    const groups = (text: string): string[] => {
      const result: string[] = [];
      let depth = 0;
      let start = 0;
      for (let index = 0; index < text.length; index += 1) {
        if (text[index] === "{" && depth++ === 0) start = index + 1;
        else if (text[index] === "}" && --depth === 0) result.push(text.slice(start, index));
      }
      return result;
    };
    const walk = (text: string): void => {
      for (const inner of groups(text)) {
        const head = /^\s*(\w+)\s*(?:,\s*(\w+)\s*,?)?/.exec(inner);
        if (!head) continue;
        found.add(head[2] ? `${head[1]}:${head[2]}` : head[1]!);
        if (head[2]) groups(inner.slice(head[0].length)).forEach(walk);
      }
    };
    walk(message);
    return [...found].sort().join("|");
  };

  it("are offered in the picker, one folder per classic locale", () => {
    expect(translatedClassicLocales.length).toBeGreaterThan(0);
    for (const locale of translatedClassicLocales) {
      expect(isClassicLocale(locale), locale).toBe(true);
      expect(offeredClassicLocales).toContain(locale);
    }
  });

  it("translate only English keys of the same namespace, with the same arguments", () => {
    const problems: string[] = [];
    for (const { locale, namespace, messages } of translationFiles) {
      const english = classicEnglishByNamespace[namespace];
      for (const [key, message] of Object.entries(messages)) {
        const source = english?.[key];
        if (source === undefined) problems.push(`${locale}/${namespace}: ${key} has no English`);
        else if (message === source) problems.push(`${locale}/${namespace}: ${key} is English`);
        else if (argumentsOf(message) !== argumentsOf(source)) {
          problems.push(`${locale}/${namespace}: ${key} arguments differ`);
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("load for a locale and keep English for keys without a translation", async () => {
    const german = await loadClassicTranslations("de", ["shared"]);
    expect(german["shared.nav.drawerTitle"]).toBeTruthy();
    expect(german["shared.nav.drawerTitle"]).not.toBe(
      classicEnglishByNamespace.shared?.["shared.nav.drawerTitle"]
    );
    expect(await loadClassicTranslations("en", ["shared"])).toEqual({});
  });
});

describe("a late classic translation", () => {
  let unsubscribe: (() => void) | undefined;

  afterEach(() => {
    unsubscribe?.();
    unsubscribe = undefined;
    vi.useRealTimers();
  });

  const watch = () => {
    vi.useFakeTimers();
    const late = vi.fn();
    unsubscribe = onLateI18nMessages(late);
    let resolve!: (messages: Record<string, string>) => void;
    let reject!: (error: Error) => void;
    const loading = new Promise<Record<string, string>>((res, rej) => {
      resolve = res;
      reject = rej;
    });
    const passed = announceLateArrival(loading, 100, 1_000);
    return { late, loading, passed, resolve, reject };
  };

  it("is announced when it arrives after the first-paint budget", async () => {
    const { late, loading, passed, resolve } = watch();
    expect(passed).toBe(loading);
    await vi.advanceTimersByTimeAsync(100);
    expect(late).not.toHaveBeenCalled();

    resolve({ "shared.nav.drawerTitle": "Menü" });
    await vi.advanceTimersByTimeAsync(0);
    expect(late).toHaveBeenCalledTimes(1);
  });

  it("is not announced when it arrives in time", async () => {
    const { late, resolve } = watch();
    await vi.advanceTimersByTimeAsync(50);
    resolve({});
    await vi.advanceTimersByTimeAsync(2_000);
    expect(late).not.toHaveBeenCalled();
  });

  it("is not announced past the download limit or after a failure", async () => {
    const tooLate = watch();
    await vi.advanceTimersByTimeAsync(1_000);
    tooLate.resolve({});
    await vi.advanceTimersByTimeAsync(0);
    expect(tooLate.late).not.toHaveBeenCalled();
    unsubscribe?.();

    const failed = watch();
    void failed.passed.catch(() => undefined);
    await vi.advanceTimersByTimeAsync(100);
    failed.reject(new Error("chunk failed"));
    await vi.advanceTimersByTimeAsync(0);
    expect(failed.late).not.toHaveBeenCalled();
  });
});
