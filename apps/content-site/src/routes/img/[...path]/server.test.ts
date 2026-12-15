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
const QUERY = "?r=4&a=cool&v=2";
const LANDSCAPE_PATH = "/img/card/landscape/en/res001_no001_normal.webp";
const LANDSCAPE_QUERY = "?r=4&a=cool&m=2&v=1";
const DECK_PATH = "/img/card/deck/en/res001_no004_normal.webp";
const DECK_QUERY = "?r=4&a=cool&m=2&lv=60&v=1";
const SLIM_PATH = "/img/card/deck-slim/en/res001_no004_normal.webp";
const GACHA_RESULT_PATH = "/img/card/gacha-result/en/res001_no001_normal.webp";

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
    ["the first thumbnail version", `${PATH}?r=4&a=cool&v=1`, 404],
    ["another composition version", `${PATH}?r=4&a=cool&v=3`, 404],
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
    ["a repeated parameter", `${PATH}?r=4&r=4&a=cool&v=2`, 400],
    ["an unknown rarity", `${PATH}?r=5&a=cool&v=2`, 400],
    ["an unknown attribute", `${PATH}?r=4&a=fire&v=2`, 400],
    ["another parameter order", `${PATH}?a=cool&r=4&v=2`, 400],
    ["a fragment-like value", `${PATH}?r=4&a=cool%23x&v=2`, 400],
    ["a thumbnail with a master rank and a level", `${PATH}?r=4&a=cool&m=2&lv=60&v=2`, 200],
    ["a thumbnail master rank over 5", `${PATH}?r=4&a=cool&m=6&v=2`, 400],
    ["a thumbnail level before its master rank", `${PATH}?r=4&a=cool&lv=60&m=2&v=2`, 400],
    ["the canonical landscape URL", `${LANDSCAPE_PATH}${LANDSCAPE_QUERY}`, 200],
    ["a landscape URL without a master rank", `${LANDSCAPE_PATH}?r=4&a=cool&v=1`, 200],
    ["another landscape version", `${LANDSCAPE_PATH}?r=4&a=cool&m=2&v=2`, 404],
    ["an unknown master rank", `${LANDSCAPE_PATH}?r=4&a=cool&m=6&v=1`, 400],
    ["the master rank after the version", `${LANDSCAPE_PATH}?r=4&a=cool&v=1&m=2`, 400],
    ["a repeated master rank", `${LANDSCAPE_PATH}?r=4&a=cool&m=2&m=2&v=1`, 400],
    ["landscape master rank 0", `${LANDSCAPE_PATH}?r=4&a=cool&m=0&v=1`, 400],
    ["the canonical deck card URL", `${DECK_PATH}${DECK_QUERY}`, 200],
    ["a deck card without a level or rank", `${DECK_PATH}?r=4&a=cool&v=1`, 200],
    ["a deck card level over 60", `${DECK_PATH}?r=4&a=cool&lv=61&v=1`, 400],
    ["a deck card level before the rank", `${DECK_PATH}?r=4&a=cool&lv=60&m=2&v=1`, 400],
    ["another deck card version", `${DECK_PATH}?r=4&a=cool&v=2`, 404],
    ["the canonical slim deck card URL", `${SLIM_PATH}?r=4&a=cool&v=1`, 200],
    ["a level on a slim deck card", `${SLIM_PATH}?r=4&a=cool&lv=60&v=1`, 400],
    ["the canonical gacha result URL", `${GACHA_RESULT_PATH}?r=4&a=cool&m=2&v=1`, 200],
    ["a level on a gacha result", `${GACHA_RESULT_PATH}?r=4&a=cool&lv=60&v=1`, 400]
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
    await answer(`/img/card/thumbnail/kr/res021_no035_after_training.webp?r=bd&a=pure&lv=7&v=2`, {
      renderer
    });
    expect(renderer.render).toHaveBeenCalledWith({
      kind: "card-thumbnail",
      region: "kr",
      assetBundleName: "res021_no035",
      trained: true,
      rarity: "bd",
      attr: "pure",
      masterRank: null,
      level: 7
    } satisfies PictureSpec);
  });

  it("renders the landscape spec the URL names", async () => {
    const renderer = fakeRenderer();
    await answer(`/img/card/landscape/jp/res021_no035_after_training.webp?r=3&a=happy&m=1&v=1`, {
      renderer
    });
    expect(renderer.render).toHaveBeenCalledWith({
      kind: "card-landscape",
      region: "jp",
      assetBundleName: "res021_no035",
      trained: true,
      rarity: "3",
      attr: "happy",
      masterRank: 1
    } satisfies PictureSpec);
  });

  it("renders the deck card spec the URL names", async () => {
    const renderer = fakeRenderer();
    await answer(`/img/card/deck/tw/res021_no035_after_training.webp?r=bd&a=cute&lv=45&v=1`, {
      renderer
    });
    expect(renderer.render).toHaveBeenCalledWith({
      kind: "card-deck",
      region: "tw",
      assetBundleName: "res021_no035",
      trained: true,
      rarity: "bd",
      attr: "cute",
      masterRank: null,
      level: 45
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

  it("composes a landscape card from the member_small art, under the same switch", async () => {
    const bytes = await sharp({
      create: { width: 1024, height: 576, channels: 3, background: "#00ff00" }
    })
      .webp()
      .toBuffer();
    const fetch = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("/sekai-en-assets/")
        ? new Response(new Uint8Array(bytes))
        : new Response("missing", { status: 404 })
    );
    vi.stubGlobal("fetch", fetch);

    const response = await get(`${LANDSCAPE_PATH}${LANDSCAPE_QUERY}`);
    expect(response.status).toBe(200);
    expect(fetch.mock.calls.map(([input]) => String(input))).toEqual([
      "https://internal-assets.example.test/sekai-jp-assets/character/member_small/res001_no001/card_normal.webp",
      "https://internal-assets.example.test/sekai-en-assets/character/member_small/res001_no001/card_normal.webp"
    ]);
    const metadata = await sharp(new Uint8Array(await response.arrayBuffer())).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 940, height: 530, hasAlpha: false });
    expect(response.headers.get("cache-control")).toBe(IMAGE_BROWSER_CACHE_CONTROL);

    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "false";
    expect((await get(`${LANDSCAPE_PATH}${LANDSCAPE_QUERY}`)).status).toBe(404);
  });

  it("composes a deck card from the member_cutout art, under the same switch", async () => {
    const bytes = await sharp({
      create: { width: 600, height: 576, channels: 3, background: "#00ff00" }
    })
      .webp()
      .toBuffer();
    const fetch = vi.fn(async (input: RequestInfo | URL) =>
      String(input).includes("/sekai-jp-assets/")
        ? new Response(new Uint8Array(bytes))
        : new Response("missing", { status: 404 })
    );
    vi.stubGlobal("fetch", fetch);

    const response = await get(`${DECK_PATH}${DECK_QUERY}`);
    expect(response.status).toBe(200);
    expect(fetch.mock.calls.map(([input]) => String(input))).toEqual([
      "https://internal-assets.example.test/sekai-jp-assets/character/member_cutout/res001_no004/normal.webp"
    ]);
    const metadata = await sharp(new Uint8Array(await response.arrayBuffer())).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 310, height: 512, hasAlpha: false });

    const slim = await get(`${SLIM_PATH}?r=4&a=cool&v=1`);
    expect(slim.status).toBe(200);
    expect(await sharp(new Uint8Array(await slim.arrayBuffer())).metadata()).toMatchObject({
      width: 200,
      height: 512
    });

    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "false";
    expect((await get(`${DECK_PATH}${DECK_QUERY}`)).status).toBe(404);
  });

  it("composes a gacha result card from the member_small art", async () => {
    const bytes = await sharp({
      create: { width: 940, height: 530, channels: 3, background: "#00ff00" }
    })
      .webp()
      .toBuffer();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(new Uint8Array(bytes)))
    );
    const response = await get(`${GACHA_RESULT_PATH}?r=4&a=cool&m=2&v=1`);
    expect(response.status).toBe(200);
    const metadata = await sharp(new Uint8Array(await response.arrayBuffer())).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 320, height: 180, hasAlpha: false });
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
