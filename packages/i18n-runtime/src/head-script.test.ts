import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  createUiLocaleHeadScript,
  createUiLocaleHeadScriptTransform,
  I18N_PENDING_ATTRIBUTE,
  repoLocaleByUiLocale,
  resolveBrowserUiLocale,
  UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER,
  type SupportedUiLocale,
  type UiLocaleHeadScriptOptions
} from "./index";

const options: UiLocaleHeadScriptOptions = {
  cookieNames: ["shared_locale", "site_locale"],
  fallback: "zh-CN",
  baseUrl: "https://i18n.test/dictionaries//",
  files: ["shared/shared", "site/common"]
};

type Page = {
  cookie?: string | (() => never);
  languages?: readonly string[] | (() => never);
};

// Runs the inline script against a minimal document, as a browser would before first paint.
const runHeadScript = (page: Page = {}, scriptOptions = options) => {
  const html = createUiLocaleHeadScript(scriptOptions);
  const source = html.slice("<script>".length, -"</script>".length);
  const attributes = new Map<string, string>();
  const links: Record<string, unknown>[] = [];
  const root = {
    lang: "",
    setAttribute: (name: string, value: string) => attributes.set(name, value),
    removeAttribute: (name: string) => attributes.delete(name)
  };
  const document = {
    documentElement: root,
    get cookie() {
      return typeof page.cookie === "function" ? page.cookie() : (page.cookie ?? "");
    },
    head: { appendChild: (link: Record<string, unknown>) => links.push(link) },
    createElement: () => ({
      setAttribute(this: Record<string, unknown>, name: string, value: string) {
        this[name] = value;
      }
    })
  };
  const navigator = {
    get languages() {
      return typeof page.languages === "function" ? page.languages() : (page.languages ?? []);
    }
  };
  (new Function("document", "navigator", source) as (...args: unknown[]) => void)(
    document,
    navigator
  );
  return {
    lang: root.lang,
    pending: () => attributes.has(I18N_PENDING_ATTRIBUTE),
    links: links.map(({ rel, href, as, crossOrigin }) => ({ rel, href, as, crossOrigin }))
  };
};

const savedValues = [
  "en",
  "ja",
  "JA_jp",
  "ko-KR",
  "zh",
  "zh-CN",
  "zh-SG",
  "zh-TW",
  "zh-HK",
  "zh-MO",
  "zh-Hans",
  "zh-Hans-HK",
  "zh-Hant",
  "zh-Hant-CN",
  "zh-yue",
  "zh-yue-Hans",
  "yue",
  "YUE_hk",
  "yue-Hans",
  "cmn-Hant",
  "cmn-TW",
  "zh-cmn-Hant-CN",
  "zh-419",
  "pt-BR",
  "ar",
  "constructor",
  "not_a_locale",
  "*",
  "",
  " ja "
];

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the inline UI language script", () => {
  it("starts with the site default with nothing saved and no browser language", () => {
    expect(runHeadScript().lang).toBe("zh-CN");
    expect(runHeadScript({}, { ...options, fallback: "en" }).lang).toBe("en");
  });

  it.each(savedValues)("reads the first cookie %j as resolveBrowserUiLocale does", (value) => {
    const cookie = `shared_locale=${encodeURIComponent(value)}`;
    expect(runHeadScript({ cookie, languages: ["ko"] }).lang).toBe(
      resolveBrowserUiLocale([value], ["ko"], "zh-CN")
    );
  });

  it.each(savedValues)("reads the second cookie %j as resolveBrowserUiLocale does", (value) => {
    const cookie = `other=1; site_locale=${encodeURIComponent(value)}`;
    expect(runHeadScript({ cookie }).lang).toBe(resolveBrowserUiLocale([null, value], [], "zh-CN"));
  });

  it.each(savedValues)("reads the browser language %j as resolveBrowserUiLocale does", (value) => {
    const languages = ["sw", value, "fr"];
    expect(runHeadScript({ languages }, { ...options, fallback: "en" }).lang).toBe(
      resolveBrowserUiLocale([], languages, "en")
    );
  });

  it("lets a recognized first cookie win over the second and the browser", () => {
    const cookie = "site_locale=ja-JP; shared_locale=ko";
    expect(runHeadScript({ cookie, languages: ["zh-TW"] }).lang).toBe("ko-KR");
    expect(runHeadScript({ cookie: "shared_locale=xx; site_locale=ja" }).lang).toBe("ja-JP");
  });

  it("skips cookies it cannot read or decode", () => {
    expect(runHeadScript({ cookie: "shared_locale=%E0%A4%A", languages: ["ja"] }).lang).toBe(
      "ja-JP"
    );
    const blocked = () => {
      throw new Error("sandboxed");
    };
    expect(runHeadScript({ cookie: blocked, languages: ["ko-KR"] }).lang).toBe("ko-KR");
    expect(runHeadScript({ languages: blocked }).lang).toBe("zh-CN");
  });

  it("leaves English visible and preloads nothing", () => {
    const page = runHeadScript({ languages: ["en-US"] });
    expect(page.lang).toBe("en");
    expect(page.pending()).toBe(false);
    expect(page.links).toEqual([]);
  });

  it("hides UI text for another language and reveals it after 2.5 s at the latest", () => {
    const page = runHeadScript({ cookie: "shared_locale=ja-JP" });
    expect(page.pending()).toBe(true);
    vi.advanceTimersByTime(2_499);
    expect(page.pending()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(page.pending()).toBe(false);
  });

  it.each<SupportedUiLocale>(["ja-JP", "zh-TW"])(
    "preconnects and preloads the route's files in %s only",
    (locale) => {
      const page = runHeadScript({ cookie: `shared_locale=${locale}` });
      const repoLocale = repoLocaleByUiLocale[locale];

      expect(page.links).toEqual([
        {
          rel: "preconnect",
          href: "https://i18n.test",
          as: undefined,
          crossOrigin: "anonymous"
        },
        ...["shared/shared", "site/common"].map((file) => ({
          rel: "preload",
          href: `https://i18n.test/dictionaries/${repoLocale}/${file}.json`,
          as: "fetch",
          crossOrigin: "anonymous"
        }))
      ]);
    }
  );

  it("still hides and reveals the text when the dictionary host is not a URL", () => {
    const page = runHeadScript(
      { cookie: "shared_locale=ko" },
      { ...options, baseUrl: "not a url" }
    );
    expect(page.lang).toBe("ko-KR");
    expect(page.pending()).toBe(true);
    expect(page.links).toEqual([]);
    vi.advanceTimersByTime(2_500);
    expect(page.pending()).toBe(false);
  });

  it("writes its configuration as a safe script string", () => {
    const html = createUiLocaleHeadScript({
      ...options,
      baseUrl: 'https://i18n.test/a"</script><script>$&'
    });
    expect(html.match(/<\/script>/g)).toHaveLength(1);
    expect(html).toContain(
      String.raw`"baseUrl":"https://i18n.test/a\"\u003c/script>\u003cscript>$&"`
    );
  });
});

describe("createUiLocaleHeadScriptTransform", () => {
  it("puts the script in place of the placeholder once and passes later chunks through", () => {
    const createScript = vi.fn(() => "<script>$&</script>");
    const transform = createUiLocaleHeadScriptTransform(createScript);
    const head = `<head>${UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER}</head>`;

    expect(transform({ html: "<!doctype html>" })).toBe("<!doctype html>");
    expect(transform({ html: head })).toBe("<head><script>$&</script></head>");
    expect(transform({ html: head })).toBe(head);
    expect(createScript).toHaveBeenCalledTimes(1);
  });
});
