import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import {
  CARD_THUMBNAIL_STAR,
  getCardThumbnailLayout,
  type CardThumbnailSpec
} from "../card-thumbnail";
import { STATIC_LAYER_NAMES, type PictureLayout, type StaticLayerName } from "../layout";
import {
  createPictureRenderer,
  DEFAULT_MAX_CONCURRENT_RENDERS,
  DEFAULT_MAX_QUEUED_RENDERS,
  PictureRendererBusyError,
  PictureSourceMissingError,
  renderPicture
} from "./index";
import type { RemoteLayerFetcher } from "./render";
import { readStaticLayer } from "./static-layers";

type Rgba = readonly [number, number, number, number];

/** A 128×128 opaque art of one colour, as the asset host's thumbnails are. */
const solidArt = (color: { r: number; g: number; b: number }): Promise<Buffer> =>
  sharp({ create: { width: 128, height: 128, channels: 3, background: color } })
    .webp({ lossless: true })
    .toBuffer();

const GREEN = { r: 0, g: 255, b: 0 };

const decode = async (bytes: Uint8Array) => {
  const { data, info } = await sharp(bytes)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number): Rgba => {
    const index = (y * info.width + x) * 4;
    return [data[index]!, data[index + 1]!, data[index + 2]!, data[index + 3]!];
  };
  return { info, at };
};

/** The colour a static layer has at (x, y) once fitted into a box of `size` pixels. */
const layerPixel = async (
  name: StaticLayerName,
  size: number,
  x: number,
  y: number,
  fit: "contain" | "fill"
): Promise<Rgba> => {
  const resized = await sharp(readStaticLayer(name))
    .resize(size, size, { fit, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .png()
    .toBuffer();
  return (await decode(resized)).at(x, y);
};

const expectClose = (actual: Rgba, expected: Rgba, tolerance = 24): void => {
  actual.forEach((channel, index) => {
    expect(Math.abs(channel - expected[index]!), `channel ${index}`).toBeLessThanOrEqual(tolerance);
  });
};

const spec = (overrides: Partial<CardThumbnailSpec> = {}): CardThumbnailSpec => ({
  kind: "card-thumbnail",
  region: "en",
  assetBundleName: "res001_no001",
  trained: false,
  rarity: "4",
  attr: "cool",
  ...overrides
});

const fetcherWith = (art: Uint8Array | null): RemoteLayerFetcher => vi.fn(async () => art);

/** Centre of star `index` on the canvas (the layout's 33-pixel boxes from x 3, 35, 67, 99). */
const starCentre = (index: number) => ({ x: [3, 35, 67, 99][index]! + 16, y: 111 + 16 });

describe("static layers", () => {
  it("embeds every static layer as a decodable PNG", async () => {
    for (const name of STATIC_LAYER_NAMES) {
      const metadata = await sharp(readStaticLayer(name)).metadata();
      expect(metadata.format, name).toBe("png");
    }
  });
});

describe("renderPicture", () => {
  it("encodes a 152×152 lossy WebP with alpha", async () => {
    // Art with transparent corners, so the picture has pixels that are not opaque.
    const art = await sharp({
      create: { width: 128, height: 128, channels: 4, background: { ...GREEN, alpha: 1 } }
    })
      .composite([
        {
          input: {
            create: { width: 8, height: 8, channels: 4, background: { ...GREEN, alpha: 0 } }
          },
          left: 120,
          top: 0,
          blend: "dest-in"
        }
      ])
      .webp({ lossless: true })
      .toBuffer();
    const body = await renderPicture(getCardThumbnailLayout(spec()), fetcherWith(art));
    const metadata = await sharp(body).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 152, height: 152, hasAlpha: true });
    const riff = Buffer.from(body).toString("latin1");
    expect(riff.slice(12, 16)).toBe("VP8X");
    // Lossy colour ("VP8 ") with a separate alpha chunk, not lossless ("VP8L").
    expect(riff).toContain("ALPH");
    expect(riff).toContain("VP8 ");
    expect(riff).not.toContain("VP8L");
  });

  it("keeps transparent pixels transparent", async () => {
    const layout: PictureLayout = {
      width: 20,
      height: 20,
      layers: [
        {
          source: { kind: "static", name: "card-icons/rarity_star_normal.png" },
          x: 0,
          y: 0,
          width: 10,
          height: 10,
          fit: "contain",
          shadows: []
        }
      ]
    };
    const { at } = await decode(await renderPicture(layout, fetcherWith(null)));
    expect(at(19, 19)[3]).toBe(0);
  });

  it("draws the art under the frame and the icons", async () => {
    const { at } = await decode(
      await renderPicture(getCardThumbnailLayout(spec()), fetcherWith(await solidArt(GREEN)))
    );
    // The middle of the card shows the art.
    expectClose(at(76, 76), [0, 255, 0, 255]);
    // The frame's opaque border covers the art.
    const frameBorder = await layerPixel("card-frames/cardFrame_S_4.png", 152, 76, 1, "fill");
    expect(frameBorder[3]).toBe(255);
    expectClose(at(76, 1), frameBorder);
    // The attribute icon sits over the frame in the top-left corner.
    const attr = await layerPixel("card-icons/icon_attribute_cool_64.png", 44, 22, 22, "contain");
    expect(attr[3]).toBe(255);
    expectClose(at(22, 22), attr);
  });

  it("draws one star per level, at the positions of the overlay", async () => {
    const star = await layerPixel("card-icons/rarity_star_normal.png", 33, 16, 16, "contain");
    expect(star[3]).toBe(255);
    const art = await solidArt(GREEN);
    const two = await decode(
      await renderPicture(getCardThumbnailLayout(spec({ rarity: "2" })), fetcherWith(art))
    );
    expectClose(two.at(starCentre(0).x, starCentre(0).y), star);
    expectClose(two.at(starCentre(1).x, starCentre(1).y), star);
    expectClose(two.at(starCentre(2).x, starCentre(2).y), [0, 255, 0, 255]);
    expect(CARD_THUMBNAIL_STAR.step * 1.52).toBeCloseTo(31.92);
  });

  it("draws trained stars for a trained card", async () => {
    const trainedStar = await layerPixel(
      "card-icons/rarity_star_afterTraining.png",
      33,
      16,
      16,
      "contain"
    );
    const { at } = await decode(
      await renderPicture(
        getCardThumbnailLayout(spec({ rarity: "4", trained: true })),
        fetcherWith(await solidArt(GREEN))
      )
    );
    for (const index of [0, 1, 2, 3]) {
      expectClose(at(starCentre(index).x, starCentre(index).y), trainedStar);
    }
  });

  it("draws the birthday frame and icon for a birthday card", async () => {
    const birthday = await layerPixel("card-icons/rarity_birthday.png", 33, 16, 16, "contain");
    const frame = await layerPixel("card-frames/cardFrame_S_bd.png", 152, 76, 1, "fill");
    const { at } = await decode(
      await renderPicture(
        getCardThumbnailLayout(spec({ rarity: "bd", trained: true })),
        fetcherWith(await solidArt(GREEN))
      )
    );
    expectClose(at(starCentre(0).x, starCentre(0).y), birthday);
    expectClose(at(starCentre(1).x, starCentre(1).y), [0, 255, 0, 255]);
    expectClose(at(76, 1), frame);
  });

  it("darkens the art just below an icon with its drop shadow", async () => {
    const white = await solidArt({ r: 255, g: 255, b: 255 });
    const layout = (shadows: boolean): PictureLayout => ({
      width: 40,
      height: 40,
      layers: [
        {
          source: { kind: "remote", key: "art", regions: ["jp"] },
          x: 0,
          y: 0,
          width: 40,
          height: 40,
          fit: "cover",
          shadows: []
        },
        {
          source: { kind: "static", name: "card-icons/rarity_star_normal.png" },
          x: 4,
          y: 4,
          width: 20,
          height: 20,
          fit: "contain",
          shadows: shadows ? [{ dx: 0, dy: 3, sigma: 1, opacity: 1 }] : []
        }
      ]
    });
    const plain = await decode(await renderPicture(layout(false), fetcherWith(white)));
    const shaded = await decode(await renderPicture(layout(true), fetcherWith(white)));
    const darkest = (image: typeof plain) =>
      Math.min(...Array.from({ length: 20 }, (_, index) => image.at(4 + index, 25)[0]));
    expect(darkest(plain)).toBeGreaterThan(240);
    expect(darkest(shaded)).toBeLessThan(200);
  });

  it("reads the art from JP first, then from the page's region", async () => {
    const art = await solidArt(GREEN);
    const fetchRemoteLayer = vi.fn<RemoteLayerFetcher>(async ({ region }) =>
      region === "en" ? art : null
    );
    await renderPicture(getCardThumbnailLayout(spec({ region: "en" })), fetchRemoteLayer);
    expect(fetchRemoteLayer.mock.calls.map(([request]) => request)).toEqual([
      { key: "thumbnail/chara/res001_no001_normal.webp", region: "jp" },
      { key: "thumbnail/chara/res001_no001_normal.webp", region: "en" }
    ]);
  });

  it("stops at the JP art when JP has it", async () => {
    const fetchRemoteLayer = fetcherWith(await solidArt(GREEN));
    await renderPicture(getCardThumbnailLayout(spec({ region: "tw" })), fetchRemoteLayer);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(1);
    expect(fetchRemoteLayer).toHaveBeenCalledWith({
      key: "thumbnail/chara/res001_no001_normal.webp",
      region: "jp"
    });
  });

  it("reports art missing from every region", async () => {
    const fetchRemoteLayer = fetcherWith(null);
    await expect(
      renderPicture(getCardThumbnailLayout(spec({ region: "kr" })), fetchRemoteLayer)
    ).rejects.toBeInstanceOf(PictureSourceMissingError);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(2);
  });

  it("rejects art over the input pixel limit before decoding it", async () => {
    const huge = await sharp({
      create: { width: 2049, height: 2048, channels: 3, background: GREEN }
    })
      .webp()
      .toBuffer();
    await expect(renderPicture(getCardThumbnailLayout(spec()), fetcherWith(huge))).rejects.toThrow(
      /pixel limit/i
    );
  });

  it("rejects art that is not an image", async () => {
    await expect(
      renderPicture(getCardThumbnailLayout(spec()), fetcherWith(new Uint8Array([1, 2, 3])))
    ).rejects.toThrow();
  });
});

describe("createPictureRenderer", () => {
  it("shares one render between concurrent requests for the same picture", async () => {
    const art = await solidArt(GREEN);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchRemoteLayer = vi.fn<RemoteLayerFetcher>(async () => {
      await gate;
      return art;
    });
    const renderer = createPictureRenderer({ fetchRemoteLayer });

    const first = renderer.render(spec({ region: "jp" }));
    const second = renderer.render(spec({ region: "jp" }));
    const other = renderer.render(spec({ region: "jp", rarity: "3" }));
    expect(second).toBe(first);
    release();
    const [a, b] = await Promise.all([first, second, other]);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(2);
    expect(b).toBe(a);
    expect(a.contentType).toBe("image/webp");
    expect(a.etag).toMatch(/^"[\w-]{43}"$/);

    // Nothing is kept once answered: the next request renders again, to the same bytes.
    const again = await renderer.render(spec({ region: "jp" }));
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(3);
    expect(again).not.toBe(a);
    expect(again.etag).toBe(a.etag);
  });

  it("forgets a failed render", async () => {
    const fetchRemoteLayer = fetcherWith(null);
    const renderer = createPictureRenderer({ fetchRemoteLayer });
    await expect(renderer.render(spec({ region: "jp" }))).rejects.toBeInstanceOf(
      PictureSourceMissingError
    );
    await expect(renderer.render(spec({ region: "jp" }))).rejects.toBeInstanceOf(
      PictureSourceMissingError
    );
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(2);
  });

  it("renders a few different pictures at once, queues a bounded number more and refuses the rest", async () => {
    expect(DEFAULT_MAX_CONCURRENT_RENDERS).toBe(4);
    expect(DEFAULT_MAX_QUEUED_RENDERS).toBe(64);
    const art = await solidArt(GREEN);
    let release: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchRemoteLayer = vi.fn<RemoteLayerFetcher>(async () => {
      await gate;
      return art;
    });
    const renderer = createPictureRenderer({
      fetchRemoteLayer,
      maxConcurrentRenders: 2,
      maxQueuedRenders: 1
    });

    const first = renderer.render(spec({ region: "jp", rarity: "1" }));
    const second = renderer.render(spec({ region: "jp", rarity: "2" }));
    expect(renderer.render(spec({ region: "jp", rarity: "1" }))).toBe(first);
    // One more waits for a free place and is shared like a running one; the next is refused.
    const queued = renderer.render(spec({ region: "jp", rarity: "3" }));
    expect(renderer.render(spec({ region: "jp", rarity: "3" }))).toBe(queued);
    await expect(renderer.render(spec({ region: "jp", rarity: "4" }))).rejects.toBeInstanceOf(
      PictureRendererBusyError
    );
    await Promise.resolve();
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(2);
    release();
    await Promise.all([first, second, queued]);
    expect(fetchRemoteLayer).toHaveBeenCalledTimes(3);

    // Finished renders free their places.
    await expect(renderer.render(spec({ region: "jp", rarity: "3" }))).resolves.toMatchObject({
      contentType: "image/webp"
    });
  });
});
