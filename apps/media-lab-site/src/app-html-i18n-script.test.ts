// @vitest-environment jsdom

import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Handle } from "@sveltejs/kit/hooks";
import { I18N_PENDING_ATTRIBUTE } from "@platform/i18n-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveVisitorUiLocale } from "#lib/i18n/client-locale.js";
import { mediaLabI18nNamespaces, loadI18nMessageBundle } from "#lib/i18n/runtime.js";
import { handle } from "./hooks.server";

// The server writes the inline script that picks the UI language before first paint into
// app.html. These tests run the rendered page's script and hold it to the module.
const appHtml = readFileSync(resolve(process.cwd(), "src/app.html"), "utf8");

type HandleInput = Parameters<Handle>[0];

const renderAppHtml = async (): Promise<string> => {
  const event = {
    cookies: { get: () => undefined },
    request: new Request("https://media-lab.example/live2d"),
    url: new URL("https://media-lab.example/live2d"),
    isDataRequest: false
  } as unknown as HandleInput["event"];
  const resolveEvent: HandleInput["resolve"] = async (_event, options) =>
    new Response(await options?.transformPageChunk?.({ html: appHtml, done: true }));
  return (await handle({ event, resolve: resolveEvent })).text();
};

const inlineI18nScript = (html: string): string => {
  const script = [
    ...new DOMParser().parseFromString(html, "text/html").querySelectorAll("script:not([src])")
  ]
    .map((element) => element.textContent ?? "")
    .find((text) => text.includes(I18N_PENDING_ATTRIBUTE));
  if (!script) throw new Error("No inline i18n script in the rendered app.html");
  return script;
};

const runScript = async () =>
  (new Function(inlineI18nScript(await renderAppHtml())) as () => void)();

const root = document.documentElement;
const addedLinks = () =>
  [...document.head.querySelectorAll<HTMLLinkElement>("link")].map((link) => ({
    rel: link.rel,
    href: link.href,
    as: link.getAttribute("as")
  }));
const setCookie = (name: string, value: string) => {
  document.cookie = `${name}=${encodeURIComponent(value)}; Path=/`;
};
const stubLanguages = (languages: readonly string[]) =>
  vi.spyOn(navigator, "languages", "get").mockReturnValue(languages);

beforeEach(() => {
  vi.useFakeTimers();
  stubLanguages([]);
});

afterEach(() => {
  document.cookie = "sekai_ui_locale=; Max-Age=0; Path=/";
  document.cookie = "media_lab_site_ui_locale=; Max-Age=0; Path=/";
  document.head.querySelectorAll("link").forEach((link) => link.remove());
  root.removeAttribute(I18N_PENDING_ATTRIBUTE);
  root.removeAttribute("lang");
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("the media-lab-site inline language script", () => {
  it("starts with English with nothing saved and no browser language", async () => {
    await runScript();
    expect(root.lang).toBe("en");
    expect(resolveVisitorUiLocale()).toBe("en");
    expect(root.hasAttribute(I18N_PENDING_ATTRIBUTE)).toBe(false);
    expect(addedLinks()).toEqual([]);
  });

  it.each([
    ["the shared cookie", () => setCookie("sekai_ui_locale", "ko")],
    ["the legacy cookie", () => setCookie("media_lab_site_ui_locale", "zh-HK")],
    ["a browser language", () => stubLanguages(["fr", "ja"])],
    [
      "the shared cookie over the legacy one",
      () => {
        setCookie("media_lab_site_ui_locale", "ja-JP");
        setCookie("sekai_ui_locale", "zh-Hans");
      }
    ]
  ])("reads %s as the module does", async (_name, arrange) => {
    arrange();
    await runScript();
    expect(root.lang).not.toBe("en");
    expect(root.lang).toBe(resolveVisitorUiLocale());
  });

  it("hides the UI text for at most 2.5 s and preloads exactly the files the app fetches", async () => {
    setCookie("sekai_ui_locale", "ja-JP");
    await runScript();
    expect(root.hasAttribute(I18N_PENDING_ATTRIBUTE)).toBe(true);

    const fetched: string[] = [];
    await loadI18nMessageBundle("ja-JP", mediaLabI18nNamespaces, async (input) => {
      fetched.push(input);
      return new Response("{}");
    });
    const links = addedLinks();
    expect(links[0]).toMatchObject({ rel: "preconnect", as: null });
    expect(links.slice(1)).toEqual(fetched.map((href) => ({ rel: "preload", href, as: "fetch" })));

    vi.advanceTimersByTime(2_500);
    expect(root.hasAttribute(I18N_PENDING_ATTRIBUTE)).toBe(false);
  });

  it("leaves the text visible without scripts: app.html itself sets no pending state", () => {
    const html = new DOMParser().parseFromString(appHtml, "text/html").documentElement;
    expect(html.getAttribute("lang")).toBe("en");
    expect(html.hasAttribute(I18N_PENDING_ATTRIBUTE)).toBe(false);
    expect(() => inlineI18nScript(appHtml)).toThrow("No inline i18n script");
  });
});
