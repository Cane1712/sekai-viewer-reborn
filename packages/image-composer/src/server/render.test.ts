import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { getCardThumbnailLayout, type CardThumbnailSpec } from "../card-thumbnail";
import { getCardLandscapeLayout, type CardLandscapeSpec } from "../card-landscape";
import {
  getCardDeckLayout,
  getCardDeckSlimLayout,
  type CardDeckSlimSpec,
  type CardDeckSpec
} from "../card-deck";
import { getCardGachaResultLayout } from "../card-gacha-result";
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

/**
 * The colour a static layer has at (x, y) once fitted into a box of `size` pixels (or
 * `size` × `height`).
 */
const layerPixel = async (
  name: StaticLayerName,
  size: number,
  x: number,
  y: number,
  fit: "contain" | "fill",
  height = size
): Promise<Rgba> => {
  const resized = await sharp(readStaticLayer(name))
    .resize(size, height, { fit, background: { r: 0, g: 0, b: 0, alpha: 0 } })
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
  masterRank: null,
  level: null,
  ...overrides
});

const fetcherWith = (art: Uint8Array | null): RemoteLayerFetcher => vi.fn(async () => art);

/** Centre of star `index` on the canvas (the layout's 22-pixel boxes from x 4, 26, 48, 70). */
const starCentre = (index: number) => ({ x: [4, 26, 48, 70][index]! + 11, y: 120 + 11 });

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
    // The attribute icon sits over the frame in its 34×36 box at (2, 0).
    const attr = await layerPixel(
      "card-icons/icon_attribute_cool_64.png",
      34,
      17,
      18,
      "contain",
      36
    );
    expect(attr[3]).toBe(255);
    expectClose(at(2 + 17, 18), attr);
  });

  it("draws one star per level, at the positions of the overlay", async () => {
    const star = await layerPixel("card-icons/rarity_star_normal.png", 22, 11, 11, "contain");
    expect(star[3]).toBe(255);
    const art = await solidArt(GREEN);
    const two = await decode(
      await renderPicture(getCardThumbnailLayout(spec({ rarity: "2" })), fetcherWith(art))
    );
    expectClose(two.at(starCentre(0).x, starCentre(0).y), star);
    expectClose(two.at(starCentre(1).x, starCentre(1).y), star);
    expectClose(two.at(starCentre(2).x, starCentre(2).y), [0, 255, 0, 255]);
  });

  it("draws the thumbnail's bar under the frame and the master rank in the corner", async () => {
    const rank = await layerPixel("master-rank/masterRank_S_3.png", 54, 27, 27, "contain");
    expect(rank[3]).toBe(255);
    const { at } = await decode(
      await renderPicture(
        getCardThumbnailLayout(spec({ masterRank: 3, level: 60 })),
        fetcherWith(await solidArt(GREEN))
      )
    );
    // Black at 60 % over the green art, right of the text and left of the rank.
    expectClose(at(80, 140), [0, 102, 0, 255]);
    // The stem of the L sprite, drawn in its 8×15 box at (6, 127).
    expect(
      at(7, 132)
        .slice(0, 3)
        .every((channel) => channel > 200)
    ).toBe(true);
    // The frame's bottom band is drawn over the bar.
    const frameBand = await layerPixel("card-frames/cardFrame_S_4.png", 152, 80, 150, "fill");
    expect(frameBand[3]).toBe(255);
    expectClose(at(80, 150), frameBand);
    expectClose(at(98 + 27, 98 + 27), rank);
  });

  it("draws trained stars for a trained card", async () => {
    const trainedStar = await layerPixel(
      "card-icons/rarity_star_afterTraining.png",
      22,
      11,
      11,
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
    const birthday = await layerPixel("card-icons/rarity_birthday.png", 22, 11, 11, "contain");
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

describe("renderPicture of a landscape card", () => {
  const landscape = (overrides: Partial<CardLandscapeSpec> = {}): CardLandscapeSpec => ({
    kind: "card-landscape",
    region: "en",
    assetBundleName: "res001_no001",
    trained: false,
    rarity: "2",
    attr: "cool",
    masterRank: null,
    ...overrides
  });

  /** Opaque art of another size than the card, as `member_small` art may be. */
  const wideArt = (): Promise<Buffer> =>
    sharp({ create: { width: 1024, height: 578, channels: 3, background: GREEN } })
      .webp({ lossless: true })
      .toBuffer();

  const render = async (spec: CardLandscapeSpec) =>
    decode(await renderPicture(getCardLandscapeLayout(spec), fetcherWith(await wideArt())));

  it("encodes a 940×530 lossy WebP without alpha", async () => {
    const body = await renderPicture(
      getCardLandscapeLayout(landscape()),
      fetcherWith(await wideArt())
    );
    const metadata = await sharp(body).metadata();
    expect(metadata).toMatchObject({ format: "webp", width: 940, height: 530, hasAlpha: false });
    const riff = Buffer.from(body).toString("latin1");
    expect(riff.slice(12, 16)).toBe("VP8 ");
    expect(riff).not.toContain("ALPH");
  });

  it("draws the art, the frame, the attribute at the top right and the stars at the bottom left", async () => {
    const { at } = await render(landscape());
    // The art fills the middle of the card.
    expectClose(at(470, 265), [0, 255, 0, 255]);
    // The frame's opaque top border covers it.
    const frameBorder = await layerPixel("card-frames/cardFrame_L_2.png", 940, 470, 2, "fill", 530);
    expect(frameBorder[3]).toBe(255);
    expectClose(at(470, 2), frameBorder);
    // The attribute icon's 88×92 box starts at x 812.
    const attr = await layerPixel(
      "card-icons/icon_attribute_cool_88.png",
      88,
      44,
      46,
      "contain",
      92
    );
    expect(attr[3]).toBe(255);
    expectClose(at(812 + 44, 46), attr);
    // Two stars in the 56-pixel boxes at y 446 and 398, none in the third slot (y 350).
    const star = await layerPixel("card-icons/rarity_star_normal.png", 56, 28, 28, "contain");
    expect(star[3]).toBe(255);
    expectClose(at(24 + 28, 446 + 28), star);
    expectClose(at(24 + 28, 398 + 28), star);
    expectClose(at(24 + 28, 350 + 28), [0, 255, 0, 255]);
  });

  it("draws the master rank at the bottom right only when one is given", async () => {
    const rank = await layerPixel("master-rank/masterRank_L_3.png", 104, 52, 52, "contain");
    expect(rank[3]).toBe(255);
    const withRank = await render(landscape({ masterRank: 3 }));
    expectClose(withRank.at(812 + 52, 402 + 52), rank);
    const withoutRank = await render(landscape());
    expectClose(withoutRank.at(812 + 52, 402 + 52), [0, 255, 0, 255]);
  });

  it("reads the member_small art from JP first, then from the page's region", async () => {
    const art = await wideArt();
    const fetchRemoteLayer = vi.fn<RemoteLayerFetcher>(async ({ region }) =>
      region === "en" ? art : null
    );
    await renderPicture(getCardLandscapeLayout(landscape({ trained: true })), fetchRemoteLayer);
    expect(fetchRemoteLayer.mock.calls.map(([request]) => request)).toEqual([
      { key: "character/member_small/res001_no001/card_after_training.webp", region: "jp" },
      { key: "character/member_small/res001_no001/card_after_training.webp", region: "en" }
    ]);
  });
});

describe("renderPicture of deck cards", () => {
  const deck = (overrides: Partial<CardDeckSpec> = {}): CardDeckSpec => ({
    kind: "card-deck",
    region: "jp",
    assetBundleName: "res001_no004",
    trained: false,
    rarity: "4",
    attr: "cool",
    masterRank: null,
    level: null,
    ...overrides
  });

  /** Opaque art of the measured `member_cutout` size. */
  const cutoutArt = (): Promise<Buffer> =>
    sharp({ create: { width: 600, height: 576, channels: 3, background: GREEN } })
      .webp({ lossless: true })
      .toBuffer();

  const render = async (layout: PictureLayout) =>
    decode(await renderPicture(layout, fetcherWith(await cutoutArt())));

  /**
   * Nearly white pixels in the level text's box, right of a one-star row (x 8 to 48), which
   * shares the box when there is no bar.
   */
  const whitePixels = (image: Awaited<ReturnType<typeof render>>): number => {
    let count = 0;
    for (let y = 456; y < 504; y += 1) {
      for (let x = 50; x < 294; x += 1) {
        const [r, g, b] = image.at(x, y);
        if (r > 200 && g > 200 && b > 200) count += 1;
      }
    }
    return count;
  };

  it("encodes a 310×512 lossy WebP without alpha", async () => {
    const body = await renderPicture(getCardDeckLayout(deck()), fetcherWith(await cutoutArt()));
    expect(await sharp(body).metadata()).toMatchObject({
      format: "webp",
      width: 310,
      height: 512,
      hasAlpha: false
    });
  });

  it("draws the 312-wide frame unscaled, one column cropped from each side", async () => {
    const { at } = await render(getCardDeckLayout(deck()));
    const { data, info } = await sharp(readStaticLayer("card-frames/cardFrame_M_4.png"))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([312, 512]);
    // The top band is opaque: canvas column x shows sprite column x + 1.
    for (const x of [100, 155, 300]) {
      const index = (2 * info.width + x + 1) * 4;
      expect(data[index + 3]).toBe(255);
      expectClose(at(x, 2), [data[index]!, data[index + 1]!, data[index + 2]!, 255], 8);
    }
    expectClose(at(155, 256), [0, 255, 0, 255]);
  });

  it("draws the bar with its level only when a level is given", async () => {
    const plain = await render(getCardDeckLayout(deck({ rarity: "1" })));
    expectClose(plain.at(300, 470), [0, 255, 0, 255]);
    expect(whitePixels(plain)).toBe(0);

    const withLevel = await render(getCardDeckLayout(deck({ rarity: "1", level: 60 })));
    // Black at 60 % over the green art.
    expectClose(withLevel.at(300, 470), [0, 102, 0, 255]);
    // "Lv.60" from x 16: its digits reach past x 50.
    expect(whitePixels(withLevel)).toBeGreaterThan(50);
    // The stem of the L sprite, drawn in its 15×26 box at (16, 470).
    expect(
      withLevel
        .at(17, 480)
        .slice(0, 3)
        .every((channel) => channel > 200)
    ).toBe(true);
  });

  it("moves the stars above the bar when it is drawn", async () => {
    const star = await layerPixel("card-icons/rarity_star_normal.png", 40, 20, 20, "contain");
    expect(star[3]).toBe(255);
    const plain = await render(getCardDeckLayout(deck({ rarity: "1" })));
    expectClose(plain.at(8 + 20, 456 + 20), star);
    const withLevel = await render(getCardDeckLayout(deck({ rarity: "1", level: 1 })));
    expectClose(withLevel.at(8 + 20, 412 + 20), star);
  });

  it("reads the member_cutout art from JP first, then from the page's region", async () => {
    const art = await cutoutArt();
    const fetchRemoteLayer = vi.fn<RemoteLayerFetcher>(async ({ region }) =>
      region === "tw" ? art : null
    );
    await renderPicture(getCardDeckLayout(deck({ region: "tw", trained: true })), fetchRemoteLayer);
    expect(fetchRemoteLayer.mock.calls.map(([request]) => request)).toEqual([
      { key: "character/member_cutout/res001_no004/after_training.webp", region: "jp" },
      { key: "character/member_cutout/res001_no004/after_training.webp", region: "tw" }
    ]);
  });

  it("encodes the slim deck card at 200×512", async () => {
    const slim: CardDeckSlimSpec = {
      kind: "card-deck-slim",
      region: "jp",
      assetBundleName: "res001_no004",
      trained: false,
      rarity: "3",
      attr: "pure"
    };
    const { info, at } = await render(getCardDeckSlimLayout(slim));
    expect([info.width, info.height]).toEqual([200, 512]);
    expectClose(at(100, 256), [0, 255, 0, 255]);
    const frameBorder = await layerPixel(
      "card-frames/cardFrame_MSlim_3.png",
      200,
      100,
      2,
      "fill",
      512
    );
    expect(frameBorder[3]).toBe(255);
    expectClose(at(100, 2), frameBorder);
  });

  it("encodes the gacha result card at 320×180 without alpha", async () => {
    const body = await renderPicture(
      getCardGachaResultLayout({
        kind: "card-gacha-result",
        region: "jp",
        assetBundleName: "res001_no004",
        trained: false,
        rarity: "4",
        attr: "cool",
        masterRank: 2
      }),
      fetcherWith(
        await sharp({ create: { width: 940, height: 530, channels: 3, background: GREEN } })
          .webp({ lossless: true })
          .toBuffer()
      )
    );
    expect(await sharp(body).metadata()).toMatchObject({
      format: "webp",
      width: 320,
      height: 180,
      hasAlpha: false
    });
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
