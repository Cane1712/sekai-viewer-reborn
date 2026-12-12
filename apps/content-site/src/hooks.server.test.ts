import type { Handle } from "@sveltejs/kit/hooks";
import { afterEach, describe, expect, it, vi } from "vitest";
import { handle } from "./hooks.server";

const privateEnv = vi.hoisted(() => ({ ROBOTS_NOINDEX: "" }));
vi.mock("$app/env/private", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get ROBOTS_NOINDEX() {
    return privateEnv.ROBOTS_NOINDEX;
  }
}));

type HandleInput = Parameters<Handle>[0];

const renderWithChunks = async (
  localeCookie: string | undefined,
  chunks: string[]
): Promise<string> => {
  const event = {
    cookies: { get: vi.fn().mockReturnValue(localeCookie) },
    request: new Request("https://example.test/"),
    url: new URL("https://example.test/")
  } as unknown as HandleInput["event"];

  const resolve: HandleInput["resolve"] = async (_event, options) => {
    const transformPageChunk = options?.transformPageChunk;
    const transformedHtml = chunks
      .map(
        (chunk, index) =>
          transformPageChunk?.({ html: chunk, done: index === chunks.length - 1 }) ?? chunk
      )
      .join("");

    return new Response(transformedHtml);
  };

  const response = await handle({ event, resolve });
  return response.text();
};

const renderWithLocaleCookie = (localeCookie: string | undefined, html: string): Promise<string> =>
  renderWithChunks(localeCookie, [html]);
const htmlDocument =
  '<!doctype html><html lang="zh-CN" dir="ltr"><head></head><body><main lang="zh-CN" dir="ltr">content</main></body></html>';

describe("content-site SSR document locale", () => {
  it.each([
    ["ko-KR", '<html lang="ko-KR" dir="ltr">'],
    ["zh-TW", '<html lang="zh-TW" dir="ltr">']
  ])("renders the root document with locale %s", async (cookie, rootTag) => {
    const html = await renderWithLocaleCookie(cookie, htmlDocument);

    expect(html).toContain(rootTag);
  });

  it("uses the default locale when the cookie is absent", async () => {
    const html = await renderWithLocaleCookie(undefined, htmlDocument);

    expect(html).toBe(htmlDocument);
  });

  it.each([
    ["JA_jp", '<html lang="ja-JP" dir="ltr">'],
    ["zh", '<html lang="zh-CN" dir="ltr">'],
    ["not_a_locale", '<html lang="zh-CN" dir="ltr">'],
    ["YUE_hk", '<html lang="zh-TW" dir="ltr">'],
    ["ar", '<html lang="zh-CN" dir="ltr">'],
    ["pt-BR", '<html lang="zh-CN" dir="ltr">']
  ])("normalizes cookie value %s for SSR", async (cookie, rootTag) => {
    const html = await renderWithLocaleCookie(cookie, htmlDocument);

    expect(html).toContain(rootTag);
  });

  it("changes only the root html attributes and leaves body attributes untouched", async () => {
    const html = await renderWithLocaleCookie("ko-KR", htmlDocument);

    expect(html).toBe(
      '<!doctype html><html lang="ko-KR" dir="ltr"><head></head><body><main lang="zh-CN" dir="ltr">content</main></body></html>'
    );
  });

  it.each([
    ["single-quoted", "<html lang='en' dir='rtl'>"],
    ["unquoted", "<html lang=en dir=rtl>"],
    ["case-insensitive", "<html LANG=en DIR='rtl'>"]
  ])("updates existing %s root attributes", async (_caseName, rootTag) => {
    const html = await renderWithLocaleCookie("ko-KR", rootTag);

    expect(html).toBe('<html lang="ko-KR" dir="ltr">');
  });

  it("inserts missing root attributes without matching longer attribute names", async () => {
    const html = await renderWithLocaleCookie("ko-KR", '<html lang-code="en" dir-extra="rtl">');

    expect(html).toBe('<html lang-code="en" dir-extra="rtl" lang="ko-KR" dir="ltr">');
  });

  it("buffers an html root tag split across chunks", async () => {
    const html = await renderWithChunks("ko-KR", [
      "<!doctype html><ht",
      "ml lang='en' dir=rtl><body>content</body></html>"
    ]);

    expect(html).toBe('<!doctype html><html lang="ko-KR" dir="ltr"><body>content</body></html>');
  });

  it("returns the original buffered HTML when no root tag arrives by the final chunk", async () => {
    const chunks = ["<!doctype html><body>no ", "root tag</body>"];
    const html = await renderWithChunks(undefined, chunks);

    expect(html).toBe(chunks.join(""));
  });

  it("leaves all later chunks unchanged after handling the root tag", async () => {
    const laterChunk = '<main lang="zh-CN" dir="ltr">content</main><html lang="en" dir="ltr">';
    const html = await renderWithChunks("ko-KR", ['<html lang="en" dir="ltr"><body>', laterChunk]);

    expect(html).toBe(`<html lang="ko-KR" dir="ltr"><body>${laterChunk}`);
  });
});

describe("content-site list URLs without a region", () => {
  it("redirects to the preferred region before rendering", async () => {
    const cookies = new Map([["content_site_preferred_region", "tw"]]);
    const event = {
      cookies: { get: (name: string) => cookies.get(name) },
      request: new Request("https://example.test/musics?q=1"),
      url: new URL("https://example.test/musics?q=1")
    } as unknown as HandleInput["event"];
    const resolve = vi.fn<HandleInput["resolve"]>();

    const response = await handle({ event, resolve });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/musics/tw?q=1");
    expect(resolve).not.toHaveBeenCalled();
  });
});

describe("content-site first-visit locale detection", () => {
  const respond = async ({
    cookie,
    acceptLanguage,
    contentType = "text/html",
    isDataRequest = false
  }: {
    cookie?: string;
    acceptLanguage?: string;
    contentType?: string;
    isDataRequest?: boolean;
  }) => {
    const event = {
      cookies: { get: () => cookie },
      request: new Request("https://example.test/", {
        headers: acceptLanguage ? { "accept-language": acceptLanguage } : {}
      }),
      url: new URL("https://example.test/"),
      isDataRequest
    } as unknown as HandleInput["event"];
    const resolve: HandleInput["resolve"] = async (_event, options) =>
      new Response(
        (await options?.transformPageChunk?.({ html: '<html lang="zh-CN">', done: true })) ?? "",
        { headers: { "content-type": contentType } }
      );
    const response = await handle({ event, resolve });
    return { html: await response.text(), vary: response.headers.get("vary") };
  };

  it("renders the browser language and varies on Accept-Language without a cookie", async () => {
    await expect(respond({ acceptLanguage: "ko-KR,ko;q=0.9,en;q=0.8" })).resolves.toEqual({
      html: '<html lang="ko-KR" dir="ltr">',
      vary: "Accept-Language"
    });
    await expect(respond({ acceptLanguage: "yue-HK" })).resolves.toEqual({
      html: '<html lang="zh-TW" dir="ltr">',
      vary: "Accept-Language"
    });
    await expect(
      respond({ acceptLanguage: "ja", contentType: "application/json", isDataRequest: true })
    ).resolves.toMatchObject({ vary: "Accept-Language" });
  });

  it("keeps the default locale when no browser language is supported", async () => {
    await expect(respond({ acceptLanguage: "sw, *;q=0.1" })).resolves.toEqual({
      html: '<html lang="zh-CN" dir="ltr">',
      vary: "Accept-Language"
    });
    await expect(respond({ acceptLanguage: "fr-FR,fr;q=0.9,de;q=0.8" })).resolves.toEqual({
      html: '<html lang="zh-CN" dir="ltr">',
      vary: "Accept-Language"
    });
  });

  it("treats a saved locale that is no longer offered as no preference", async () => {
    await expect(respond({ cookie: "es-419", acceptLanguage: "ja-JP" })).resolves.toEqual({
      html: '<html lang="ja-JP" dir="ltr">',
      vary: "Accept-Language"
    });
  });

  it("lets a valid locale cookie win without varying on Accept-Language", async () => {
    await expect(respond({ cookie: "ja-JP", acceptLanguage: "fr" })).resolves.toEqual({
      html: '<html lang="ja-JP" dir="ltr">',
      vary: null
    });
  });

  it("does not vary other responses on Accept-Language", async () => {
    await expect(
      respond({ acceptLanguage: "fr", contentType: "application/json" })
    ).resolves.toMatchObject({ vary: null });
  });
});

describe("content-site ROBOTS_NOINDEX switch", () => {
  afterEach(() => {
    privateEnv.ROBOTS_NOINDEX = "";
  });

  const pageEvent = (path = "/", acceptLanguage?: string) =>
    ({
      cookies: { get: () => undefined },
      request: new Request(`https://example.test${path}`, {
        headers: acceptLanguage ? { "accept-language": acceptLanguage } : {}
      }),
      url: new URL(`https://example.test${path}`),
      isDataRequest: false
    }) as unknown as HandleInput["event"];
  const htmlPage: HandleInput["resolve"] = async () =>
    new Response("<html>", { headers: { "content-type": "text/html" } });

  it("marks page responses noindex when on, without touching Vary", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";

    const response = await handle({ event: pageEvent("/", "ja"), resolve: htmlPage });

    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    expect(response.headers.get("vary")).toBe("Accept-Language");
    await expect(response.text()).resolves.toBe("<html>");
  });

  it("marks the region-list redirect noindex when on", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";

    const response = await handle({ event: pageEvent("/cards"), resolve: vi.fn() });

    expect(response.status).toBe(302);
    expect(response.headers.get("location")).toBe("/cards/jp");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("copies a response with immutable headers without buffering its body", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("streamed"));
        controller.close();
      }
    });
    const original = new Response(body, {
      status: 203,
      statusText: "Proxied",
      headers: { "content-type": "application/json", "cache-control": "no-store" }
    });
    const headers = original.headers;
    vi.spyOn(headers, "set").mockImplementation(() => {
      throw new TypeError("immutable");
    });

    const response = await handle({ event: pageEvent("/api/x"), resolve: async () => original });

    expect(response).not.toBe(original);
    expect(response.body).toBe(body);
    expect(response.status).toBe(203);
    expect(response.statusText).toBe("Proxied");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
    await expect(response.text()).resolves.toBe("streamed");
  });

  it("marks a Response.redirect passthrough noindex when on", async () => {
    privateEnv.ROBOTS_NOINDEX = "true";

    const response = await handle({
      event: pageEvent("/old"),
      resolve: async () => Response.redirect("https://example.test/new", 301)
    });

    expect(response.status).toBe(301);
    expect(response.headers.get("location")).toBe("https://example.test/new");
    expect(response.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it.each(["", "false"])("adds no header when the switch is %j", async (value) => {
    privateEnv.ROBOTS_NOINDEX = value;
    const original = new Response("<html>", { headers: { "content-type": "text/html" } });

    const page = await handle({ event: pageEvent(), resolve: async () => original });
    const redirect = await handle({ event: pageEvent("/cards"), resolve: vi.fn() });

    expect(page).toBe(original);
    expect(page.headers.has("x-robots-tag")).toBe(false);
    expect(redirect.headers.has("x-robots-tag")).toBe(false);
  });
});
