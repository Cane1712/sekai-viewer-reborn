import type { Handle } from "@sveltejs/kit/hooks";
import { describe, expect, it, vi } from "vitest";
import { handle } from "./hooks.server";

type HandleInput = Parameters<Handle>[0];

const renderWithLocaleCookie = async (localeCookie: string | undefined): Promise<string> => {
  const event = {
    cookies: { get: vi.fn().mockReturnValue(localeCookie) },
    request: new Request("https://media-lab.example/"),
    url: new URL("https://media-lab.example/")
  } as unknown as HandleInput["event"];
  const resolve: HandleInput["resolve"] = async (_event, options) =>
    new Response(
      await options?.transformPageChunk?.({
        html: '<!doctype html><html lang="en"><body></body></html>',
        done: true
      })
    );

  const response = await handle({ event, resolve });
  expect(event.cookies.get).toHaveBeenCalledWith("media_lab_site_ui_locale");
  return response.text();
};

describe("media-lab-site SSR document locale", () => {
  it.each([
    ["ko-KR", "ko-KR", '<html lang="ko-KR" dir="ltr">'],
    ["a normalized cookie", "zh_tw", '<html lang="zh-TW" dir="ltr">'],
    ["a Cantonese cookie", "yue", '<html lang="zh-TW" dir="ltr">'],
    ["a dropped locale cookie", "ar", '<html lang="en" dir="ltr">'],
    ["an unsupported cookie", "xx", '<html lang="en" dir="ltr">'],
    ["no cookie", undefined, '<html lang="en" dir="ltr">']
  ])("renders the root html tag for %s", async (_caseName, cookie, rootTag) => {
    await expect(renderWithLocaleCookie(cookie)).resolves.toBe(
      `<!doctype html>${rootTag}<body></body></html>`
    );
  });
});

describe("media-lab-site first-visit locale detection", () => {
  const respond = async (cookie: string | undefined, acceptLanguage: string) => {
    const event = {
      cookies: {
        get: (name: string) => (name === "media_lab_site_ui_locale" ? cookie : undefined)
      },
      request: new Request("https://example.test/", {
        headers: { "accept-language": acceptLanguage }
      }),
      url: new URL("https://example.test/"),
      isDataRequest: false
    } as unknown as HandleInput["event"];
    const resolve: HandleInput["resolve"] = async (_event, options) =>
      new Response(
        (await options?.transformPageChunk?.({ html: '<html lang="en">', done: true })) ?? "",
        { headers: { "content-type": "text/html" } }
      );
    const response = await handle({ event, resolve });
    return { html: await response.text(), vary: response.headers.get("vary") };
  };

  it("renders the browser language and varies on Accept-Language without a cookie", async () => {
    await expect(respond(undefined, "zh-HK,zh;q=0.9")).resolves.toEqual({
      html: '<html lang="zh-TW" dir="ltr">',
      vary: "Accept-Language"
    });
  });

  it("lets a valid locale cookie win", async () => {
    await expect(respond("ko-KR", "zh-HK")).resolves.toEqual({
      html: '<html lang="ko-KR" dir="ltr">',
      vary: null
    });
  });
});
