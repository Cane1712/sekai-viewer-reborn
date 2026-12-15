// @vitest-environment node
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  PictureRendererBusyError,
  PictureSourceMissingError,
  type RenderedPicture
} from "@platform/image-composer/server";
import type { PictureSpec } from "@platform/image-composer";
import {
  createComposedImageHandler,
  type ComposedImageRenderer
} from "#lib/server/composed-image.js";
import {
  IMAGE_BROWSER_CACHE_CONTROL,
  IMAGE_EDGE_CACHE_CONTROL,
  NO_STORE_CONTROL
} from "#lib/server/page-cache.js";

const privateEnv = vi.hoisted(() => ({
  PAGE_CACHE: "",
  SEKAI_REMOTE_ASSET_BASE_URL: "https://internal-assets.example.test/"
}));
vi.mock("$app/env/private", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  get PAGE_CACHE() {
    return privateEnv.PAGE_CACHE;
  },
  get SEKAI_REMOTE_ASSET_BASE_URL() {
    return privateEnv.SEKAI_REMOTE_ASSET_BASE_URL;
  }
}));
const publicEnv = vi.hoisted(() => ({ PUBLIC_COMPOSED_CARD_THUMBNAILS: "true" }));
vi.mock("$app/env/public", async (importOriginal) => ({
  ...(await importOriginal<Record<string, string>>()),
  PUBLIC_REMOTE_ASSET_BASE_URL: "https://assets.example.test",
  get PUBLIC_COMPOSED_CARD_THUMBNAILS() {
    return publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS;
  }
}));

import { GET } from "./+server";

const PATH = "/img/card/thumbnail/en/res001_no001_normal.webp";
const QUERY = "?r=4&a=cool&v=1";

const picture: RenderedPicture = {
  body: new Uint8Array([82, 73, 70, 70]),
  etag: '"picture-etag"',
  contentType: "image/webp"
};

const fakeRenderer = (render: ComposedImageRenderer["render"] = async () => picture) => ({
  render: vi.fn(render)
});

const request = (target: string, headers: Record<string, string> = {}) => {
  const url = new URL(target, "https://site.example.test");
  return { request: new Request(url, { headers }), url };
};

const answer = (
  target: string,
  {
    headers = {},
    renderer = fakeRenderer(),
    allowedReferers = ""
  }: {
    headers?: Record<string, string>;
    renderer?: ComposedImageRenderer;
    allowedReferers?: string;
  } = {}
) =>
  createComposedImageHandler({ renderer, allowedReferers })({
    ...request(target, headers),
    cacheHeaders: { "cache-control": IMAGE_BROWSER_CACHE_CONTROL }
  });

afterEach(() => {
  privateEnv.PAGE_CACHE = "";
  publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
  vi.unstubAllGlobals();
});

describe("composed image switch", () => {
  it.each(["", "false"])(
    "answers 404 before reading the URL while the switch is %j",
    async (value) => {
      publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = value;
      const renderer = fakeRenderer();
      for (const target of [`${PATH}${QUERY}`, "/img/anything?x=1"]) {
        const response = await answer(target, {
          renderer,
          allowedReferers: "site.example.test",
          headers: { referer: "https://hotlinker.test/" }
        });
        expect(response.status).toBe(404);
        expect(response.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
        expect(response.headers.get("etag")).toBeNull();
      }
      expect(renderer.render).not.toHaveBeenCalled();
    }
  );
});

describe("composed image validation", () => {
  it.each([
    ["the canonical URL", `${PATH}${QUERY}`, 200],
    ["another composition version", `${PATH}?r=4&a=cool&v=2`, 404],
    ["an unknown picture kind", `/img/card/banner/en/res001_no001_normal.webp${QUERY}`, 404],
    ["a path outside a picture", `/img${QUERY}`, 404],
    ["an unknown region", `/img/card/thumbnail/xx/res001_no001_normal.webp${QUERY}`, 400],
    ["a name with a dot", `/img/card/thumbnail/en/res001.no001_normal.webp${QUERY}`, 400],
    ["a name with an encoded slash", `/img/card/thumbnail/en/res%2F001_normal.webp${QUERY}`, 400],
    [
      "a name with an encoded character",
      `/img/card/thumbnail/en/res001%5Fno001_normal.webp${QUERY}`,
      400
    ],
    ["a name with a space", `/img/card/thumbnail/en/res 001_normal.webp${QUERY}`, 400],
    ["an unknown art state", `/img/card/thumbnail/en/res001_no001_trained.webp${QUERY}`, 400],
    ["a missing query", PATH, 400],
    ["a missing parameter", `${PATH}?r=4&a=cool`, 400],
    ["an unknown parameter", `${PATH}${QUERY}&w=100`, 400],
    ["a repeated parameter", `${PATH}?r=4&r=4&a=cool&v=1`, 400],
    ["an unknown rarity", `${PATH}?r=5&a=cool&v=1`, 400],
    ["an unknown attribute", `${PATH}?r=4&a=fire&v=1`, 400],
    ["another parameter order", `${PATH}?a=cool&r=4&v=1`, 400],
    ["a fragment-like value", `${PATH}?r=4&a=cool%23x&v=1`, 400]
  ])("answers %s with %i", async (_label, target, status) => {
    const renderer = fakeRenderer();
    const response = await answer(target, { renderer });
    expect(response.status).toBe(status);
    expect(renderer.render).toHaveBeenCalledTimes(status === 200 ? 1 : 0);
    if (status !== 200) {
      expect(response.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
      expect(response.headers.get("etag")).toBeNull();
    }
  });

  it("renders the spec the URL names", async () => {
    const renderer = fakeRenderer();
    await answer(`/img/card/thumbnail/kr/res021_no035_after_training.webp?r=bd&a=pure&v=1`, {
      renderer
    });
    expect(renderer.render).toHaveBeenCalledWith({
      kind: "card-thumbnail",
      region: "kr",
      assetBundleName: "res021_no035",
      trained: true,
      rarity: "bd",
      attr: "pure"
    } satisfies PictureSpec);
  });
});

describe("composed image Referer policy", () => {
  const allowedReferers = "site.example.test,.example.org";

  it.each([
    ["no Referer", {}, 200],
    ["the site itself", { referer: "https://site.example.test/cards/jp" }, 200],
    ["an allowed subdomain", { referer: "https://www.example.org/" }, 200],
    ["the bare domain of a suffix entry", { referer: "https://example.org/" }, 403],
    ["another site", { referer: "https://hotlinker.test/page" }, 403],
    ["a malformed Referer", { referer: "not a url" }, 403],
    ["an empty Referer", { referer: "" }, 403]
  ])("answers %s with %i", async (_label, headers, status) => {
    const renderer = fakeRenderer();
    const response = await answer(`${PATH}${QUERY}`, { headers, renderer, allowedReferers });
    expect(response.status).toBe(status);
    if (status === 403) {
      expect(response.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
      expect(renderer.render).not.toHaveBeenCalled();
    }
  });

  it("checks nothing without an allow list", async () => {
    const response = await answer(`${PATH}${QUERY}`, {
      headers: { referer: "https://hotlinker.test/" }
    });
    expect(response.status).toBe(200);
  });

  it("refuses an invalid allow list", () => {
    expect(() => createComposedImageHandler({ allowedReferers: "https://site.test" })).toThrow();
  });
});

describe("composed image answers", () => {
  it("sends the picture with its type, length, ETag and cache headers", async () => {
    const response = await answer(`${PATH}${QUERY}`);
    expect(response.status).toBe(200);
    expect(Object.fromEntries(response.headers)).toEqual({
      "cache-control": IMAGE_BROWSER_CACHE_CONTROL,
      "content-length": "4",
      "content-type": "image/webp",
      etag: '"picture-etag"'
    });
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(picture.body);
  });

  it.each(['"picture-etag"', 'W/"picture-etag"', '"other", "picture-etag"', "*"])(
    "answers If-None-Match %s with 304 and the cache headers",
    async (ifNoneMatch) => {
      const response = await answer(`${PATH}${QUERY}`, {
        headers: { "if-none-match": ifNoneMatch }
      });
      expect(response.status).toBe(304);
      expect(await response.text()).toBe("");
      expect(response.headers.get("etag")).toBe('"picture-etag"');
      expect(response.headers.get("cache-control")).toBe(IMAGE_BROWSER_CACHE_CONTROL);
    }
  );

  it("sends the picture for another ETag", async () => {
    const response = await answer(`${PATH}${QUERY}`, { headers: { "if-none-match": '"old"' } });
    expect(response.status).toBe(200);
  });

  it("answers art missing from every bucket with 404", async () => {
    const renderer = fakeRenderer(async () => {
      throw new PictureSourceMissingError("thumbnail/chara/res001_no001_normal.webp");
    });
    const response = await answer(`${PATH}${QUERY}`, { renderer });
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
  });

  it("answers 503 with Retry-After while the renderer is saturated", async () => {
    const renderer = fakeRenderer(async () => {
      throw new PictureRendererBusyError();
    });
    const response = await answer(`${PATH}${QUERY}`, { renderer });
    expect(response.status).toBe(503);
    expect(response.headers.get("retry-after")).toBe("1");
    expect(response.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
    expect(response.headers.get("etag")).toBeNull();
  });

  it("answers an upstream or decoding failure with 502", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const renderer = fakeRenderer(async () => {
      throw new Error("upstream");
    });
    const response = await answer(`${PATH}${QUERY}`, { renderer });
    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
    expect(error).toHaveBeenCalled();
  });
});

describe("GET /img/[...path]", () => {
  const art = () =>
    sharp({ create: { width: 128, height: 128, channels: 3, background: "#00ff00" } })
      .webp()
      .toBuffer();

  const get = (target: string, headers: Record<string, string> = {}) =>
    GET(request(target, headers) as Parameters<typeof GET>[0]) as Promise<Response>;

  it("composes the art read from JP, then the region's bucket of the internal asset origin", async () => {
    const bytes = await art();
    const fetch = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("/sekai-en-assets/")
        ? new Response(new Uint8Array(bytes))
        : new Response("missing", { status: 404 })
    );
    vi.stubGlobal("fetch", fetch);

    const response = await get(`${PATH}${QUERY}`);
    expect(response.status).toBe(200);
    expect(fetch.mock.calls.map(([input]) => String(input))).toEqual([
      "https://internal-assets.example.test/sekai-jp-assets/thumbnail/chara/res001_no001_normal.webp",
      "https://internal-assets.example.test/sekai-en-assets/thumbnail/chara/res001_no001_normal.webp"
    ]);
    const metadata = await sharp(new Uint8Array(await response.arrayBuffer())).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 152, height: 152 });
    expect(response.headers.get("cache-control")).toBe(IMAGE_BROWSER_CACHE_CONTROL);
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBeNull();
  });

  it("answers HEAD with the headers of the picture and no body", async () => {
    const bytes = await art();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array(bytes)))
    );
    const url = new URL(`${PATH}${QUERY}`, "https://site.example.test");
    const get = await GET({ request: new Request(url), url } as Parameters<typeof GET>[0]);
    const head = await GET({
      request: new Request(url, { method: "HEAD" }),
      url
    } as Parameters<typeof GET>[0]);
    expect(head.status).toBe(200);
    expect(head.headers.get("content-type")).toBe("image/webp");
    expect(head.headers.get("etag")).toBe(get.headers.get("etag"));
    expect(head.headers.get("content-length")).toBe(get.headers.get("content-length"));
    expect(head.headers.get("cache-control")).toBe(IMAGE_BROWSER_CACHE_CONTROL);
  });

  it("answers art over the input pixel limit with 502 no-store", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const huge = await sharp({
      create: { width: 2049, height: 2048, channels: 3, background: "#00ff00" }
    })
      .webp()
      .toBuffer();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array(huge)))
    );
    const response = await get(`${PATH}${QUERY}`);
    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
    expect(response.headers.get("etag")).toBeNull();
    expect(String(error.mock.calls[0]?.[1])).toMatch(/pixel limit/i);
  });

  it("adds the edge header with PAGE_CACHE on", async () => {
    privateEnv.PAGE_CACHE = "true";
    const bytes = await art();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array(bytes)))
    );
    const response = await get(`${PATH}${QUERY}`);
    expect(response.headers.get("cache-control")).toBe(IMAGE_BROWSER_CACHE_CONTROL);
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBe(IMAGE_EDGE_CACHE_CONTROL);

    const revalidation = await get(`${PATH}${QUERY}`, {
      "if-none-match": response.headers.get("etag")!
    });
    expect(revalidation.status).toBe(304);
    expect(revalidation.headers.get("cloudflare-cdn-cache-control")).toBe(IMAGE_EDGE_CACHE_CONTROL);
  });

  it("answers art missing from both buckets with 404 no-store", async () => {
    privateEnv.PAGE_CACHE = "true";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("missing", { status: 404 }))
    );
    const response = await get(`${PATH}${QUERY}`);
    expect(response.status).toBe(404);
    expect(response.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
    expect(response.headers.get("cloudflare-cdn-cache-control")).toBeNull();
  });
});
