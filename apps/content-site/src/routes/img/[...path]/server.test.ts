// @vitest-environment node
import sharp from "sharp";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  getPictureEtag,
  PictureRendererBusyError,
  PictureRenderTimeoutError,
  PictureSourceMissingError,
  type RenderedPicture
} from "@platform/image-composer/server";
import { parsePictureUrl, type PictureSpec } from "@platform/image-composer";
import {
  createComposedImageHandler,
  type ComposedImageRenderer
} from "#lib/server/composed-image.js";
import {
  IMAGE_BROWSER_CACHE_CONTROL,
  IMAGE_EDGE_CACHE_CONTROL,
  IMAGE_PARTIAL_BROWSER_CACHE_CONTROL,
  IMAGE_PARTIAL_EDGE_CACHE_CONTROL,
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
const QUERY = "?r=4&a=cool&v=3";
const LANDSCAPE_PATH = "/img/card/landscape/en/res001_no001_normal.webp";
const LANDSCAPE_QUERY = "?r=4&a=cool&m=2&v=1";
const DECK_PATH = "/img/card/deck/en/res001_no004_normal.webp";
const DECK_QUERY = "?r=4&a=cool&m=2&lv=60&v=2";
const SLIM_PATH = "/img/card/deck-slim/en/res001_no004_normal.webp";
const GACHA_RESULT_PATH = "/img/card/gacha-result/en/res001_no001_normal.webp";
const HONOR_PATH = "/img/honor/regular/en/main.webp";
const BONDS_PATH = "/img/honor/bonds/en/main.webp";
const BONDS_QUERY = "?u1=21&u2=26&w=honorname_2126_01_03&r=3&lv=2&v=1";

/** The complete-picture ETag of a canonical `/img/…` URL. */
const etagOf = (target: string): string => {
  const url = new URL(target, "https://site.example.test");
  const parsed = parsePictureUrl(url.pathname.slice("/img/".length), url.search);
  if (!parsed.ok) throw new Error(`not a picture URL: ${target}`);
  return getPictureEtag(parsed.spec);
};

const picture: RenderedPicture = {
  body: new Uint8Array([82, 73, 70, 70]),
  etag: '"picture-etag"',
  contentType: "image/webp",
  complete: true,
  timing: { waitMs: 12.34, readMs: 4.06, queueMs: 0, drawMs: 35.25 }
};

/** A renderer of `picture`, tagged as the real one tags a complete picture. */
const fakeRenderer = (
  render: ComposedImageRenderer["render"] = async (spec) => ({
    ...picture,
    etag: getPictureEtag(spec)
  })
) => ({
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
    cacheHeaders: { "cache-control": IMAGE_BROWSER_CACHE_CONTROL },
    partialCacheHeaders: { "cache-control": IMAGE_PARTIAL_BROWSER_CACHE_CONTROL }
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
    ["the second thumbnail version", `${PATH}?r=4&a=cool&lv=60&v=2`, 404],
    ["another composition version", `${PATH}?r=4&a=cool&v=4`, 404],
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
    ["a repeated parameter", `${PATH}?r=4&r=4&a=cool&v=3`, 400],
    ["an unknown rarity", `${PATH}?r=5&a=cool&v=3`, 400],
    ["an unknown attribute", `${PATH}?r=4&a=fire&v=3`, 400],
    ["another parameter order", `${PATH}?a=cool&r=4&v=3`, 400],
    ["a fragment-like value", `${PATH}?r=4&a=cool%23x&v=3`, 400],
    ["a thumbnail with a master rank and a level", `${PATH}?r=4&a=cool&m=2&lv=60&v=3`, 200],
    ["a thumbnail master rank over 5", `${PATH}?r=4&a=cool&m=6&v=3`, 400],
    ["a thumbnail level before its master rank", `${PATH}?r=4&a=cool&lv=60&m=2&v=3`, 400],
    ["the canonical landscape URL", `${LANDSCAPE_PATH}${LANDSCAPE_QUERY}`, 200],
    ["a landscape URL without a master rank", `${LANDSCAPE_PATH}?r=4&a=cool&v=1`, 200],
    ["another landscape version", `${LANDSCAPE_PATH}?r=4&a=cool&m=2&v=2`, 404],
    ["an unknown master rank", `${LANDSCAPE_PATH}?r=4&a=cool&m=6&v=1`, 400],
    ["the master rank after the version", `${LANDSCAPE_PATH}?r=4&a=cool&v=1&m=2`, 400],
    ["a repeated master rank", `${LANDSCAPE_PATH}?r=4&a=cool&m=2&m=2&v=1`, 400],
    ["landscape master rank 0", `${LANDSCAPE_PATH}?r=4&a=cool&m=0&v=1`, 400],
    ["the canonical deck card URL", `${DECK_PATH}${DECK_QUERY}`, 200],
    ["a deck card without a level or rank", `${DECK_PATH}?r=4&a=cool&v=2`, 200],
    ["a deck card level over 60", `${DECK_PATH}?r=4&a=cool&lv=61&v=2`, 400],
    ["a deck card level before the rank", `${DECK_PATH}?r=4&a=cool&lv=60&m=2&v=2`, 400],
    ["the first deck card version", `${DECK_PATH}?r=4&a=cool&lv=60&v=1`, 404],
    ["another deck card version", `${DECK_PATH}?r=4&a=cool&v=3`, 404],
    ["the canonical slim deck card URL", `${SLIM_PATH}?r=4&a=cool&v=1`, 200],
    ["a level on a slim deck card", `${SLIM_PATH}?r=4&a=cool&lv=60&v=1`, 400],
    ["the canonical gacha result URL", `${GACHA_RESULT_PATH}?r=4&a=cool&m=2&v=1`, 200],
    ["a level on a gacha result", `${GACHA_RESULT_PATH}?r=4&a=cool&lv=60&v=1`, 400],
    ["the canonical honor URL", `${HONOR_PATH}?b=honor_0001&r=3&lv=7&v=1`, 200],
    ["another honor version", `${HONOR_PATH}?b=honor_0001&r=3&v=2`, 404],
    ["an unknown honor variant", `/img/honor/medal/en/main.webp?b=honor_0001&r=3&v=1`, 404],
    [
      "an honor in a numbered sub slot",
      `/img/honor/regular/en/sub1.webp?b=honor_0001&r=3&v=1`,
      400
    ],
    ["an honor name with a slash", `${HONOR_PATH}?b=honor%2F0001&r=3&v=1`, 400],
    ["an honor word in a sub slot", `/img/honor/regular/en/sub.webp?b=a&r=3&w=b&v=1`, 400],
    ["honor parameters out of order", `${HONOR_PATH}?r=3&b=honor_0001&v=1`, 400],
    ["the canonical bonds honor URL", `${BONDS_PATH}${BONDS_QUERY}`, 200],
    [
      "free bonds colours",
      `${BONDS_PATH}?c1=33ccbb&ch1=chr_sd_21_01&c2=3366cc&ch2=chr_sd_26_01&r=3&v=1`,
      400
    ],
    ["a character unit outside the colour table", `${BONDS_PATH}?u1=21&u2=57&r=3&v=1`, 400],
    ["an honor level drawn as a lower one", `${HONOR_PATH}?b=honor_0001&r=3&lv=17&v=1`, 400],
    [
      "a clear count drawn as a lower one",
      `/img/honor/live-master/en/main.webp?b=honor_3009_100&r=4&cc=2105&v=1`,
      400
    ]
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
    await answer(`/img/card/thumbnail/kr/res021_no035_after_training.webp?r=bd&a=pure&lv=7&v=3`, {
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
    await answer(`/img/card/deck/tw/res021_no035_after_training.webp?r=bd&a=cute&lv=45&v=2`, {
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

describe("composed honor validation", () => {
  it("renders the honor spec the URL names", async () => {
    const renderer = fakeRenderer();
    await answer(`/img/honor/live-master/kr/sub.webp?b=honor_3009_100&r=4&cc=105&v=1`, {
      renderer
    });
    expect(renderer.render).toHaveBeenCalledWith({
      kind: "honor-live-master",
      region: "kr",
      slot: "sub",
      body: "honor_3009_100",
      rarity: 4,
      level: null,
      clearCount: 105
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
      etag: etagOf(`${PATH}${QUERY}`),
      "server-timing": "wait;dur=12.3, read;dur=4.1, queue;dur=0.0, draw;dur=35.3"
    });
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(picture.body);
  });

  it("sends Server-Timing with a rendered picture only", async () => {
    const rendered = await answer(`${PATH}${QUERY}`, { headers: { "if-none-match": "*" } });
    expect(rendered.status).toBe(304);
    const failing = fakeRenderer(async () => {
      throw new PictureRendererBusyError();
    });
    const busy = await answer(`${PATH}${QUERY}`, { renderer: failing });
    expect(busy.status).toBe(503);
    const malformed = await answer(`${PATH}?a=cool&r=4&v=3`);
    expect(malformed.status).toBe(400);
    for (const response of [rendered, busy, malformed]) {
      expect(response.headers.get("server-timing")).toBeNull();
    }
  });

  it.each([
    ["the ETag", (etag: string) => etag],
    ["the weak ETag", (etag: string) => `W/${etag}`],
    ["a list with the ETag", (etag: string) => `"other", ${etag}`],
    ["the ETag and *", (etag: string) => `*, ${etag}`]
  ])(
    "answers If-None-Match naming %s of the complete picture with 304, without a render",
    async (_label, ifNoneMatch) => {
      const etag = etagOf(`${PATH}${QUERY}`);
      const renderer = fakeRenderer();
      const response = await answer(`${PATH}${QUERY}`, {
        renderer,
        headers: { "if-none-match": ifNoneMatch(etag) }
      });
      expect(response.status).toBe(304);
      expect(await response.text()).toBe("");
      expect(Object.fromEntries(response.headers)).toEqual({
        "cache-control": IMAGE_BROWSER_CACHE_CONTROL,
        etag
      });
      expect(renderer.render).not.toHaveBeenCalled();
    }
  );

  it("tells the complete ETag of each URL apart", async () => {
    const renderer = fakeRenderer();
    const response = await answer(`${PATH}?r=4&a=pure&v=3`, {
      renderer,
      headers: { "if-none-match": etagOf(`${PATH}${QUERY}`) }
    });
    expect(response.status).toBe(200);
    expect(renderer.render).toHaveBeenCalledOnce();
  });

  // RFC 9110: `*` is false only when a current representation exists, which only a render tells.
  it("renders for If-None-Match *: 304 for a picture that exists, 404 for one that does not", async () => {
    const renderer = fakeRenderer();
    const response = await answer(`${PATH}${QUERY}`, {
      renderer,
      headers: { "if-none-match": "*" }
    });
    expect(response.status).toBe(304);
    expect(response.headers.get("etag")).toBe(etagOf(`${PATH}${QUERY}`));
    expect(renderer.render).toHaveBeenCalledOnce();

    const missing = fakeRenderer(async () => {
      throw new PictureSourceMissingError("thumbnail/chara/res001_no001_normal.webp");
    });
    const absent = await answer(`${PATH}${QUERY}`, {
      renderer: missing,
      headers: { "if-none-match": "*" }
    });
    expect(absent.status).toBe(404);
    expect(absent.headers.get("etag")).toBeNull();
    expect(missing.render).toHaveBeenCalledOnce();
  });

  it("checks the gates before the ETag shortcut", async () => {
    const ifNoneMatch = { "if-none-match": `*, ${etagOf(`${PATH}${QUERY}`)}` };
    const renderer = fakeRenderer();
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "false";
    expect((await answer(`${PATH}${QUERY}`, { renderer, headers: ifNoneMatch })).status).toBe(404);
    publicEnv.PUBLIC_COMPOSED_CARD_THUMBNAILS = "true";
    const refused = await answer(`${PATH}${QUERY}`, {
      renderer,
      allowedReferers: "site.example.test",
      headers: { ...ifNoneMatch, referer: "https://hotlinker.test/" }
    });
    expect(refused.status).toBe(403);
    for (const [target, status] of [
      [`${PATH}?a=cool&r=4&v=3`, 400],
      [`${PATH}${QUERY}&w=1`, 400],
      [`${PATH}?r=4&a=cool&v=4`, 404],
      [`/img/card/banner/en/res001_no001_normal.webp${QUERY}`, 404]
    ] as const) {
      const response = await answer(target, { renderer, headers: ifNoneMatch });
      expect(response.status, target).toBe(status);
      expect(response.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
      expect(response.headers.get("etag")).toBeNull();
    }
    expect(renderer.render).not.toHaveBeenCalled();
  });

  it("sends the picture for another ETag", async () => {
    const response = await answer(`${PATH}${QUERY}`, { headers: { "if-none-match": '"old"' } });
    expect(response.status).toBe(200);
  });

  it("keeps a picture drawn without an optional layer briefly, 200 and 304 alike", async () => {
    const renderer = fakeRenderer(async () => ({
      ...picture,
      etag: '"partial-picture"',
      complete: false
    }));
    const response = await answer(`${PATH}${QUERY}`, { renderer });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe(IMAGE_PARTIAL_BROWSER_CACHE_CONTROL);
    expect(response.headers.get("cache-control")).not.toContain("immutable");
    expect(response.headers.get("etag")).toBe('"partial-picture"');
    // Its ETag is not the complete one, so its revalidation renders again.
    const revalidation = await answer(`${PATH}${QUERY}`, {
      renderer,
      headers: { "if-none-match": '"partial-picture"' }
    });
    expect(revalidation.status).toBe(304);
    expect(revalidation.headers.get("cache-control")).toBe(IMAGE_PARTIAL_BROWSER_CACHE_CONTROL);
    expect(renderer.render).toHaveBeenCalledTimes(2);
  });

  it("answers a render past its deadline with 502", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const renderer = fakeRenderer(async () => {
      throw new PictureRenderTimeoutError(10_000);
    });
    const response = await answer(`${PATH}${QUERY}`, { renderer });
    expect(response.status).toBe(502);
    expect(response.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
    expect(response.headers.get("etag")).toBeNull();
    expect(error).toHaveBeenCalled();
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

  it("composes an honor from its region's and the JP bucket, bonds art with ?v=2", async () => {
    const png = (width: number, height: number) =>
      sharp({ create: { width, height, channels: 4, background: "#ffffff" } })
        .png()
        .toBuffer();
    const files: Record<string, Buffer> = {
      "sekai-jp-assets/honor_background/honor_bg_style_01_21/degree_main.webp": await png(380, 80),
      "sekai-jp-assets/honor_medal/medal/icon_degree_medal1.webp": await png(64, 72),
      "sekai-en-assets/bonds_honor/character/chr_sd_21_01.webp?v=2": await png(160, 136),
      "sekai-en-assets/bonds_honor/character/chr_sd_26_01.webp?v=2": await png(160, 136),
      "sekai-en-assets/bonds_honor/word/honorname_2126_01_03.webp?v=2": await png(380, 80)
    };
    const fetch = vi.fn(async (input: RequestInfo | URL) => {
      const key = String(input).replace("https://internal-assets.example.test/", "");
      const bytes = files[key];
      return bytes ? new Response(new Uint8Array(bytes)) : new Response("missing", { status: 404 });
    });
    vi.stubGlobal("fetch", fetch);

    const regular = await get(
      "/img/honor/regular/en/main.webp?bg=honor_bg_style_01_21&r=4&lv=2&md=1&v=1"
    );
    expect(regular.status).toBe(200);
    expect(fetch.mock.calls.map(([input]) => String(input)).sort()).toEqual([
      "https://internal-assets.example.test/sekai-jp-assets/honor_background/honor_bg_style_01_21/degree_main.webp",
      "https://internal-assets.example.test/sekai-jp-assets/honor_medal/medal/icon_degree_medal1.webp"
    ]);
    expect(await sharp(new Uint8Array(await regular.arrayBuffer())).metadata()).toMatchObject({
      format: "webp",
      width: 380,
      height: 80
    });

    fetch.mockClear();
    const bonds = await get(`${BONDS_PATH}${BONDS_QUERY}`);
    expect(bonds.status).toBe(200);
    expect(fetch.mock.calls.map(([input]) => String(input)).sort()).toEqual([
      "https://internal-assets.example.test/sekai-en-assets/bonds_honor/character/chr_sd_21_01.webp?v=2",
      "https://internal-assets.example.test/sekai-en-assets/bonds_honor/character/chr_sd_26_01.webp?v=2",
      "https://internal-assets.example.test/sekai-en-assets/bonds_honor/word/honorname_2126_01_03.webp?v=2"
    ]);

    // A body missing from its bucket is a missing picture.
    expect((await get(`${HONOR_PATH}?b=honor_9999&r=3&v=1`)).status).toBe(404);
  });

  it("serves an honor without its missing medal briefly, and fails on a refused medal", async () => {
    privateEnv.PAGE_CACHE = "true";
    const body = await sharp({
      create: { width: 380, height: 80, channels: 4, background: "#ffffff" }
    })
      .png()
      .toBuffer();
    const medalStatus = { value: 404 };
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: RequestInfo | URL) =>
        String(input).includes("/honor_medal/")
          ? new Response("medal", { status: medalStatus.value })
          : new Response(new Uint8Array(body))
      )
    );
    const target = `${HONOR_PATH}?b=honor_0001&r=3&lv=2&md=1&v=1`;

    const partial = await get(target);
    expect(partial.status).toBe(200);
    expect(partial.headers.get("etag")).toMatch(/^"partial-[\w-]{43}"$/);
    expect(partial.headers.get("etag")).not.toBe(etagOf(target));
    expect(partial.headers.get("cache-control")).toBe(IMAGE_PARTIAL_BROWSER_CACHE_CONTROL);
    expect(partial.headers.get("cloudflare-cdn-cache-control")).toBe(
      IMAGE_PARTIAL_EDGE_CACHE_CONTROL
    );

    // A 403 may mean the origin refuses this server, so the medal is not left out silently.
    const error = vi.spyOn(console, "error").mockImplementation(() => undefined);
    medalStatus.value = 403;
    const refused = await get(target);
    expect(refused.status).toBe(502);
    expect(refused.headers.get("cache-control")).toBe(NO_STORE_CONTROL);
    expect(error).toHaveBeenCalled();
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
    expect(response.headers.get("etag")).toBe(etagOf(`${PATH}${QUERY}`));

    vi.mocked(fetch).mockClear();
    const revalidation = await get(`${PATH}${QUERY}`, {
      "if-none-match": response.headers.get("etag")!
    });
    expect(revalidation.status).toBe(304);
    expect(revalidation.headers.get("cloudflare-cdn-cache-control")).toBe(IMAGE_EDGE_CACHE_CONTROL);
    // Answered from the URL alone: no art was read.
    expect(fetch).not.toHaveBeenCalled();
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
