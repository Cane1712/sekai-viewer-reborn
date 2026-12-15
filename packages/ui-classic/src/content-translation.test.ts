import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  CONTENT_TRANS_MODE_STORAGE_KEY,
  composeCharacterName,
  contentTranslationLanguage,
  extraContentNamesUrl,
  interpolateContentTranslation,
  parseExtraContentNames,
  readTranslationKey,
  type ContentTransMode
} from "./content-translation";
import { createContentTranslation } from "./content-translation.svelte";

const EXTRA = "https://names.test/content-names";
const COMMUNITY = "https://i18n-json.sekai.best";

const files: Record<string, unknown> = {
  [`${EXTRA}/en/card_prefix.json`]: {
    first: { "12": "Official", "15": "こんにちは2", "16": "Same as ja", "17": "同じ" },
    last: { "18": "Last en", "19": "Last only" }
  },
  [`${EXTRA}/en/character_name.json`]: {
    first: { "2.firstName": "Tenma", "2.givenName": "Saki" },
    last: null
  },
  [`${EXTRA}/fr/card_prefix.json`]: { first: null, last: { "13": "Overlay fr" } },
  "/names/en/card_prefix.json": { first: { "12": "Same origin" }, last: null },
  [`${COMMUNITY}/fr/card_prefix.json`]: { "12": "Bonjour" },
  [`${COMMUNITY}/ja/character_name.json`]: {},
  [`${COMMUNITY}/en/card_prefix.json`]: { "12": "Hello", "17": "Community", "18": "Community 18" },
  [`${COMMUNITY}/ja/card_prefix.json`]: {
    "12": "こんにちは",
    "13": "ja only",
    "16": "Same as ja",
    "17": "同じ",
    "19": "ja 19"
  },
  [`${COMMUNITY}/en/character_name.json`]: {
    "1": { firstName: "Hoshino", givenName: "Ichika" }
  }
};

const fetcher = vi.fn(async (input: RequestInfo | URL) => {
  const file = files[String(input)];
  return file === undefined
    ? new Response("", { status: 404 })
    : new Response(JSON.stringify(file), { status: 200 });
});

const settle = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));
const requestedUrls = (): string[] => fetcher.mock.calls.map(([input]) => String(input));

let extraBase: string;
let uiLocale: string | null;
let modeCookie: string | null;
let translation: ReturnType<typeof createContentTranslation>;

beforeEach(() => {
  extraBase = EXTRA;
  uiLocale = null;
  modeCookie = null;
  localStorage.clear();
  fetcher.mockClear();
  translation = createContentTranslation({
    fetcher: fetcher as unknown as typeof fetch,
    extraNamesBaseUrl: () => extraBase,
    uiLocale: () => uiLocale,
    modeCookie: {
      read: () => modeCookie,
      write: (mode: ContentTransMode) => {
        modeCookie = mode;
      }
    }
  });
});

/** Asks for `contentKey` so its sources load, waits for them, then asks again. */
const lookupLoaded = async (contentKey: string): Promise<string | null | undefined> => {
  translation.lookupPageContentTranslation(contentKey);
  await settle();
  await settle();
  return translation.lookupPageContentTranslation(contentKey);
};

describe("content translation helpers", () => {
  it("maps UI locales to the community folders", () => {
    expect(contentTranslationLanguage("ja-JP")).toBe("ja");
    expect(contentTranslationLanguage("ko-KR")).toBe("ko");
    expect(contentTranslationLanguage("zh-TW")).toBe("zh-TW");
    expect(contentTranslationLanguage("pt")).toBe("pt-BR");
    expect(contentTranslationLanguage("en")).toBe("en");
  });

  it("reads plain and dotted keys, and composes names in the language's order", () => {
    const file = { "1": { firstName: "Hoshino", givenName: "Ichika" }, "2.x": "flat" };
    expect(readTranslationKey(file, "1.givenName")).toBe("Ichika");
    expect(readTranslationKey(file, "2.x")).toBe("flat");
    expect(readTranslationKey(file, "3")).toBeNull();
    expect(composeCharacterName(file, "1", "en")).toBe("Ichika Hoshino");
    expect(composeCharacterName(file, "1", "ja")).toBe("Hoshino Ichika");
    expect(composeCharacterName(file, "9", "en")).toBeNull();
  });

  it("builds an extra names file's address as given, without the base path", () => {
    expect(extraContentNamesUrl("zh-TW", "card_prefix", EXTRA)).toBe(
      `${EXTRA}/zh-TW/card_prefix.json`
    );
    expect(extraContentNamesUrl("en", "music_titles", "/names/")).toBe(
      "/names/en/music_titles.json"
    );
    expect(extraContentNamesUrl("en", "music_titles", "")).toBeNull();
    expect(extraContentNamesUrl("en", "music_titles", undefined)).toBeNull();
  });

  it("encodes the language and the namespace of an extra names file's address", () => {
    expect(extraContentNamesUrl("a/b", "x?y", EXTRA)).toBe(`${EXTRA}/a%2Fb/x%3Fy.json`);
  });

  it("reads only a well-formed extra names file", () => {
    expect(parseExtraContentNames({ first: { a: "b" }, last: null })).toEqual({
      first: { a: "b" },
      last: null
    });
    expect(parseExtraContentNames({})).toEqual({ first: null, last: null });
    expect(parseExtraContentNames({ first: { a: 1 } })).toBeNull();
    expect(parseExtraContentNames("x")).toBeNull();
  });

  it("validates both parts of an extra names file, arrays included", () => {
    expect(parseExtraContentNames({ first: null, last: { a: 1 } })).toBeNull();
    expect(parseExtraContentNames({ first: ["wrong"], last: null })).toBeNull();
    expect(parseExtraContentNames({ first: null, last: ["wrong"] })).toBeNull();
    expect(parseExtraContentNames({ first: { a: "b" }, last: { c: "d" } })).toEqual({
      first: { a: "b" },
      last: { c: "d" }
    });
  });
});

describe("browser loader", () => {
  it("loads a namespace once, then answers from it with the Japanese fallback", async () => {
    expect(translation.lookupPageContentTranslation("card_prefix:13")).toBeUndefined();
    await settle();
    await settle();
    expect(translation.lookupPageContentTranslation("card_prefix:13")).toBe("ja only");
    expect(translation.lookupPageContentTranslation("card_prefix:14")).toBeNull();
    // The extra names file, the English file and the Japanese file, once each.
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("puts first names before the community file", async () => {
    // Key 12 is in `first` ("Official"), the English file ("Hello") and the Japanese file.
    expect(await lookupLoaded("card_prefix:12")).toBe("Official");
    expect(translation.lookupPageContentTranslation("card_prefix:15")).toBe("こんにちは2");
    expect(fetcher).toHaveBeenCalledWith(`${EXTRA}/en/card_prefix.json`, expect.anything());
  });

  it("puts the community file before last names", async () => {
    // Key 18 is in the English file ("Community 18") and in `last` ("Last en").
    expect(await lookupLoaded("card_prefix:18")).toBe("Community 18");
  });

  it("puts last names before the Japanese file", async () => {
    // Key 19 is in `last` ("Last only") and the Japanese file, not in the English file.
    expect(await lookupLoaded("card_prefix:19")).toBe("Last only");
    uiLocale = "fr";
    expect(await lookupLoaded("card_prefix:13")).toBe("Overlay fr");
    expect(translation.lookupPageContentTranslation("card_prefix:12")).toBe("Bonjour");
  });

  it("skips a first name equal to the Japanese entry", async () => {
    // Key 17 is "同じ" in `first` and in the Japanese file, "Community" in the English file.
    expect(await lookupLoaded("card_prefix:17")).toBe("Community");
    // Key 16 has no English entry, so the Japanese entry stands.
    expect(translation.lookupPageContentTranslation("card_prefix:16")).toBe("Same as ja");
  });

  it("waits for every source of the namespace before answering", async () => {
    let releaseJapanese: () => void = () => {};
    const japaneseHeld = new Promise<void>((resolve) => {
      releaseJapanese = resolve;
    });
    translation.setContentTranslationFetcher((async (input: RequestInfo | URL) => {
      if (String(input) === `${COMMUNITY}/ja/card_prefix.json`) await japaneseHeld;
      return fetcher(input);
    }) as typeof fetch);
    translation.lookupPageContentTranslation("card_prefix:12");
    await settle();
    await settle();
    expect(translation.lookupPageContentTranslation("card_prefix:12")).toBeUndefined();
    releaseJapanese();
    await settle();
    await settle();
    expect(translation.lookupPageContentTranslation("card_prefix:12")).toBe("Official");
  });

  it("takes a missing extra names file as no extra names", async () => {
    uiLocale = "es";
    expect(await lookupLoaded("card_prefix:13")).toBe("ja only");
    expect(requestedUrls()).toEqual([
      `${COMMUNITY}/ja/card_prefix.json`,
      `${EXTRA}/es/card_prefix.json`,
      `${COMMUNITY}/es/card_prefix.json`
    ]);
  });

  it("takes a failed extra names source as no extra names", async () => {
    const failing = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).startsWith(EXTRA)) throw new TypeError("network");
      return fetcher(input);
    });
    translation.setContentTranslationFetcher(failing as unknown as typeof fetch);
    expect(await lookupLoaded("card_prefix:12")).toBe("Hello");
    expect(translation.lookupPageContentTranslation("card_prefix:13")).toBe("ja only");
  });

  it("asks for no extra names when no source is configured", async () => {
    extraBase = "";
    expect(await lookupLoaded("card_prefix:12")).toBe("Hello");
    expect(requestedUrls()).toEqual([
      `${COMMUNITY}/ja/card_prefix.json`,
      `${COMMUNITY}/en/card_prefix.json`
    ]);
  });

  it("reads a same-origin path as given", async () => {
    extraBase = "/names";
    expect(await lookupLoaded("card_prefix:12")).toBe("Same origin");
    expect(requestedUrls()).toContain("/names/en/card_prefix.json");
  });

  it("asks nothing for Japanese beyond the Japanese file", async () => {
    uiLocale = "ja-JP";
    expect(await lookupLoaded("card_prefix:13")).toBe("ja only");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });

  it("composes an extra character name from its parts", async () => {
    expect(await lookupLoaded("character_name:2")).toBe("Saki Tenma");
  });

  it("composes a character's whole name from its parts", async () => {
    expect(await lookupLoaded("character_name:1")).toBe("Ichika Hoshino");
  });

  it("loads nothing in mode original", () => {
    translation.saveContentTransMode("original");
    expect(translation.lookupPageContentTranslation("card_prefix:12")).toBeUndefined();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("loads nothing for a visitor whose saved mode is original, before it applies", async () => {
    modeCookie = "original";
    expect(translation.lookupPageContentTranslation("card_prefix:12")).toBeUndefined();
    await settle();
    expect(translation.currentContentTransMode()).toBe("original");
    expect(translation.lookupPageContentTranslation("card_prefix:12")).toBeUndefined();
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("loads nothing without a fetcher", async () => {
    translation.setContentTranslationFetcher(null);
    expect(await lookupLoaded("card_prefix:12")).toBeUndefined();
  });

  it("keeps each instance's sources apart", async () => {
    const other = createContentTranslation({
      fetcher: null,
      extraNamesBaseUrl: () => "",
      uiLocale: () => null,
      modeCookie: { read: () => null, write: () => {} }
    });
    expect(await lookupLoaded("card_prefix:12")).toBe("Official");
    expect(other.lookupPageContentTranslation("card_prefix:12")).toBeUndefined();
  });
});

describe("mode", () => {
  it("starts at classic's default and applies the saved mode after hydration", async () => {
    localStorage.setItem(CONTENT_TRANS_MODE_STORAGE_KEY, "translated");
    expect(translation.currentContentTransMode()).toBe("both");
    await settle();
    expect(translation.currentContentTransMode()).toBe("translated");
  });

  it("saves a choice in the cookie and the storage key", () => {
    translation.saveContentTransMode("original");
    expect(modeCookie).toBe("original");
    expect(localStorage.getItem(CONTENT_TRANS_MODE_STORAGE_KEY)).toBe("original");
    expect(translation.currentContentTransMode()).toBe("original");
  });

  it("prefers the cookie over the older storage key", async () => {
    localStorage.setItem(CONTENT_TRANS_MODE_STORAGE_KEY, "translated");
    modeCookie = "original";
    translation.currentContentTransMode();
    await settle();
    expect(translation.currentContentTransMode()).toBe("original");
  });

  it("ignores a cookie that names no mode", async () => {
    localStorage.setItem(CONTENT_TRANS_MODE_STORAGE_KEY, "translated");
    modeCookie = "sideways";
    translation.currentContentTransMode();
    await settle();
    expect(translation.currentContentTransMode()).toBe("translated");
  });
});

describe("linear string helpers", () => {
  // The regexes these helpers replaced; the results must stay the same.
  const oldInterpolate = (text: string, values: Record<string, string | number>): string =>
    text.replace(/\{\{\s*-?\s*([^}]+?)\s*\}\}/g, (match, name: string) =>
      Object.hasOwn(values, name) ? String(values[name]) : match
    );
  const values = { name: "Miku", count: 3, "-": "dash" };

  it.each([
    "Hello {{name}}",
    "Hello {{ name }}, {{count}} times",
    "Unescaped {{- name}} and {{ -name }} and {{-  name}}",
    "Unknown {{other}} stays",
    "Only a dash {{-}}",
    "Broken {{name} and {name}} and {{ name",
    "Two {{name}}{{count}}",
    "No placeholders"
  ])("fills %j as the old regex did", (text) => {
    expect(interpolateContentTranslation(text, values)).toBe(oldInterpolate(text, values));
  });

  it("fills the inner placeholder of a triple brace (the old regex left it whole)", () => {
    expect(interpolateContentTranslation("Nested {{{name}}}", values)).toBe("Nested {Miku}");
  });

  it("stays fast on long unclosed placeholders", () => {
    const text = `{{{{|${" ".repeat(50_000)}`;
    const started = performance.now();
    expect(interpolateContentTranslation(text, values)).toBe(text);
    expect(performance.now() - started).toBeLessThan(200);
  });

  it("strips any run of trailing slashes from the names base", () => {
    expect(extraContentNamesUrl("en", "x", `${EXTRA}///`)).toBe(`${EXTRA}/en/x.json`);
    expect(extraContentNamesUrl("en", "x", " /// ")).toBeNull();
    const started = performance.now();
    expect(extraContentNamesUrl("en", "x", `a${"/".repeat(50_000)}b`)).toBe(
      `a${"/".repeat(50_000)}b/en/x.json`
    );
    expect(performance.now() - started).toBeLessThan(200);
  });
});
