import { describe, expect, it, vi } from "vitest";
import type { RenderedPicture } from "@platform/image-composer/server";

vi.mock("$app/env/private", () => ({
  PAGE_CACHE: "",
  COMPOSED_IMAGE_ALLOWED_REFERERS: "",
  SEKAI_REMOTE_ASSET_BASE_URL: "https://storage.test"
}));
vi.mock("$app/env/public", () => ({
  PUBLIC_COMPOSED_CARD_THUMBNAILS: "true",
  PUBLIC_REMOTE_ASSET_BASE_URL: "/storage"
}));

const { PictureRendererBusyError, PictureSourceMissingError } =
  await import("@platform/image-composer/server");
const { COMPLETE_CACHE, createComposedImageHandler, serverAssetBase } =
  await import("./composed-image.js");

const PATH = "/img/card/thumbnail/jp/res003_no046_normal.webp?r=4&a=cute&v=3";
const picture: RenderedPicture = {
  body: new Uint8Array([1, 2, 3]),
  contentType: "image/webp",
  etag: '"p1"',
  complete: true,
  timing: { waitMs: 0, readMs: 1, queueMs: 0, drawMs: 2 }
};
const ask = (
  handler: ReturnType<typeof createComposedImageHandler>,
  path = PATH,
  headers: Record<string, string> = {}
) => {
  const url = new URL(path, "https://neo.test");
  return handler(new Request(url, { headers }), url);
};

describe("serverAssetBase", () => {
  it("takes the first absolute base", () => {
    expect(serverAssetBase(undefined, "/storage")).toBeNull();
    expect(serverAssetBase(" https://a.test ", "https://b.test")).toBe("https://a.test");
    expect(serverAssetBase("", "https://b.test")).toBe("https://b.test");
  });
});

describe("createComposedImageHandler", () => {
  it("serves a picture with an immutable cache", async () => {
    const render = vi.fn(() => Promise.resolve(picture));
    const response = await ask(createComposedImageHandler({ renderer: { render } }));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/webp");
    expect(response.headers.get("cache-control")).toBe(COMPLETE_CACHE);
    expect(render).toHaveBeenCalledWith(expect.objectContaining({ kind: "card-thumbnail" }));
  });

  it("answers 404 while pictures are off, without rendering", async () => {
    const render = vi.fn(() => Promise.resolve(picture));
    const handler = createComposedImageHandler({ renderer: { render }, enabled: () => false });
    expect((await ask(handler)).status).toBe(404);
    expect(render).not.toHaveBeenCalled();
  });

  it("refuses other sites, bad URLs, missing art and a busy renderer, never cached", async () => {
    const failing = (error: Error) =>
      createComposedImageHandler({ renderer: { render: () => Promise.reject(error) } });
    const referred = createComposedImageHandler({
      renderer: { render: () => Promise.resolve(picture) },
      allowedReferers: "neo.test"
    });
    const answers = [
      await ask(referred, PATH, { referer: "https://other.test/" }),
      await ask(
        failing(new Error("x")),
        "/img/card/thumbnail/jp/res003_no046_normal.webp?r=9&a=cute&v=3"
      ),
      await ask(failing(new PictureSourceMissingError("gone"))),
      await ask(failing(new PictureRendererBusyError())),
      await ask(failing(new Error("network")))
    ];
    expect(answers.map((answer) => answer.status)).toEqual([403, 400, 404, 503, 502]);
    expect(
      answers.every((answer) => answer.headers.get("cache-control") === "private, no-store")
    ).toBe(true);
    expect(answers[3].headers.get("retry-after")).toBe("1");
  });
});
