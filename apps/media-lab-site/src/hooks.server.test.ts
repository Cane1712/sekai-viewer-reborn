import type { Handle } from "@sveltejs/kit/hooks";
import { UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER } from "@platform/i18n-runtime";
import { describe, expect, it, vi } from "vitest";
import { handle } from "./hooks.server";

type HandleInput = Parameters<Handle>[0];

const appHtmlHead = `<head>${UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER}</head>`;

const renderPage = async (visitor: { cookie?: string; acceptLanguage?: string }) => {
  const event = {
    cookies: { get: vi.fn().mockReturnValue(visitor.cookie) },
    request: new Request("https://media-lab.example/", {
      headers: visitor.acceptLanguage ? { "accept-language": visitor.acceptLanguage } : {}
    }),
    url: new URL("https://media-lab.example/"),
    isDataRequest: false
  } as unknown as HandleInput["event"];
  const resolve: HandleInput["resolve"] = async (_event, options) => {
    const transform = options?.transformPageChunk;
    const html = [];
    for (const chunk of [appHtmlHead, UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER]) {
      html.push(await transform?.({ html: chunk, done: false }));
    }
    return new Response(html.join(""), { headers: { "content-type": "text/html" } });
  };
  const response = await handle({ event, resolve });
  expect(event.cookies.get).not.toHaveBeenCalled();
  return { html: await response.text(), vary: response.headers.get("vary") };
};

describe("media-lab-site visitor-neutral HTML", () => {
  it.each([
    ["a saved locale", { cookie: "ko-KR" }],
    ["a browser language", { acceptLanguage: "zh-HK,zh;q=0.9" }],
    ["nothing", {}]
  ])("renders the same document for %s, without Vary", async (_name, visitor) => {
    const page = await renderPage(visitor);
    expect(page).toEqual(await renderPage({}));
    expect(page.vary).toBeNull();
  });

  it("writes the language script into the head once, with the site's cookies and files", async () => {
    const { html } = await renderPage({});
    const script = html.slice("<head>".length, html.indexOf("</head>"));

    expect(html.endsWith(`</head>${UI_LOCALE_HEAD_SCRIPT_PLACEHOLDER}`)).toBe(true);
    expect(script).toContain('"cookies":["sekai_ui_locale","media_lab_site_ui_locale"]');
    expect(script).toContain('"fallback":"en"');
    expect(script).toContain(
      '"files":["shared/shared","media-lab-site/common","media-lab-site/home","media-lab-site/live2d","media-lab-site/chibi","media-lab-site/story-reader"]'
    );
  });
});
