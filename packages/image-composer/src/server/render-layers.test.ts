import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { getHonorLayout, type HonorBondsSpec } from "../honor";
import type { LayerMask, PictureLayer, PictureLayout } from "../layout";
import { PictureSourceMissingError, renderPicture } from "./index";
import {
  createDrawCache,
  MAX_CACHED_DRAWINGS,
  staticDrawings,
  type RemoteLayerFetcher
} from "./render";
import { readStaticLayer } from "./static-layers";

/** The encoded picture alone. */
const renderBody = async (...args: Parameters<typeof renderPicture>) =>
  (await renderPicture(...args)).body;

type Rgba = readonly [number, number, number, number];
type Color = Readonly<{ r: number; g: number; b: number }>;

const RED = { r: 255, g: 0, b: 0 };
const GREEN = { r: 0, g: 255, b: 0 };
const BLUE = { r: 0, g: 0, b: 255 };
const WHITE = { r: 255, g: 255, b: 255 };

/** A lossless image of vertical colour bands, `widths[i]` pixels of `colors[i]` each. */
const bands = async (
  colors: readonly Color[],
  widths: readonly number[],
  height: number
): Promise<Buffer> => {
  const width = widths.reduce((sum, value) => sum + value, 0);
  const data = Buffer.alloc(width * height * 4);
  let x = 0;
  colors.forEach((color, index) => {
    for (let column = x; column < x + widths[index]!; column++) {
      for (let y = 0; y < height; y++) {
        data.set([color.r, color.g, color.b, 255], (y * width + column) * 4);
      }
    }
    x += widths[index]!;
  });
  return sharp(data, { raw: { width, height, channels: 4 } })
    .png()
    .toBuffer();
};

const plain = (color: Color, width: number, height: number) => bands([color], [width], height);

const decode = async (bytes: Uint8Array) => {
  const { data, info } = await sharp(bytes)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    at: (x: number, y: number): Rgba => {
      const index = (y * info.width + x) * 4;
      return [data[index]!, data[index + 1]!, data[index + 2]!, data[index + 3]!];
    }
  };
};

const expectClose = (actual: Rgba, expected: Rgba, tolerance = 24): void => {
  actual.forEach((channel, index) => {
    expect(Math.abs(channel - expected[index]!), `channel ${index}`).toBeLessThanOrEqual(tolerance);
  });
};

/** Renders `layers` on a `width`×`height` canvas, each remote key answered from `files`. */
const render = async (
  width: number,
  height: number,
  layers: readonly PictureLayer[],
  files: Readonly<Record<string, Uint8Array>>
) => {
  const fetcher = vi.fn<RemoteLayerFetcher>(async ({ key }) => files[key] ?? null);
  const layout: PictureLayout = { width, height, layers };
  const { body, complete } = await renderPicture(layout, fetcher);
  return { picture: await decode(body), complete, fetcher };
};

const remote = (
  key: string,
  box: Pick<PictureLayer, "x" | "y" | "width" | "height">,
  extra: Partial<PictureLayer> = {}
): PictureLayer => ({
  source: { kind: "remote", key, regions: ["jp"] },
  ...box,
  fit: "fill",
  ...extra
});

describe("renderPicture layer options", () => {
  it("multiplies a white sprite by its tint", async () => {
    const { picture } = await render(
      8,
      8,
      [remote("a", { x: 0, y: 0, width: 8, height: 8 }, { tint: { ...RED, alpha: 1 } })],
      { a: await plain(WHITE, 8, 8) }
    );
    expectClose(picture.at(4, 4), [255, 0, 0, 255]);
    const { picture: faded } = await render(
      8,
      8,
      [remote("a", { x: 0, y: 0, width: 8, height: 8 }, { tint: { ...GREEN, alpha: 0.5 } })],
      { a: await plain(WHITE, 8, 8) }
    );
    expectClose(faded.at(4, 4), [0, 255, 0, 128]);
  });

  it("turns a layer half a turn", async () => {
    const art = await bands([RED, BLUE], [4, 4], 8);
    const { picture } = await render(
      8,
      8,
      [remote("a", { x: 0, y: 0, width: 8, height: 8 }, { rotate: 180 })],
      { a: art }
    );
    expectClose(picture.at(1, 4), [0, 0, 255, 255]);
    expectClose(picture.at(6, 4), [255, 0, 0, 255]);
  });

  it("stretches only the centre of a sliced layer", async () => {
    // Bands wide enough that the lossy encoding's colour blocks never mix two of them.
    const art = await bands([RED, GREEN, BLUE], [4, 6, 4], 4);
    const layer = remote(
      "a",
      { x: 0, y: 0, width: 40, height: 4 },
      { fit: "slice", slice: { left: 4, right: 4 } }
    );
    const { picture } = await render(40, 4, [layer], { a: art });
    for (const x of [0, 2]) expectClose(picture.at(x, 2), [255, 0, 0, 255]);
    for (const x of [6, 20, 33]) expectClose(picture.at(x, 2), [0, 255, 0, 255]);
    for (const x of [37, 39]) expectClose(picture.at(x, 2), [0, 0, 255, 255]);
    // Narrower than both borders, the borders shrink alike and the centre is gone.
    const { picture: narrow } = await render(4, 4, [{ ...layer, width: 4 }], { a: art });
    expectClose(narrow.at(0, 2), [255, 0, 0, 255], 40);
    expectClose(narrow.at(3, 2), [0, 0, 255, 255], 40);
  });

  it("hides a layer where its masks are transparent, a turned mask turned", async () => {
    const maskName = "honor/bonds/mask_degree_sub.png";
    const expected = await decode(
      await sharp(readStaticLayer(maskName)).resize(26, 20, { fit: "fill" }).png().toBuffer()
    );
    const mask: LayerMask = {
      source: { kind: "static", name: maskName },
      x: 0,
      y: 0,
      width: 26,
      height: 20,
      fit: "fill"
    };
    const files = { a: await plain(GREEN, 26, 20) };
    const box = { x: 0, y: 0, width: 26, height: 20 };
    const { picture } = await render(26, 20, [remote("a", box, { masks: [mask] })], files);
    const { picture: turned } = await render(
      26,
      20,
      [remote("a", box, { masks: [{ ...mask, rotate: 180 }] })],
      files
    );
    const points = [
      [0, 0],
      [2, 10],
      [13, 10],
      [24, 10],
      [25, 19]
    ] as const;
    expect(new Set(points.map(([x, y]) => expected.at(x, y)[3] > 128)).size).toBe(2);
    for (const [x, y] of points) {
      expect(Math.abs(picture.at(x, y)[3] - expected.at(x, y)[3]), `${x},${y}`).toBeLessThan(8);
      expect(
        Math.abs(turned.at(25 - x, 19 - y)[3] - expected.at(x, y)[3]),
        `turned ${x},${y}`
      ).toBeLessThan(8);
    }
  });

  it("places a fractional box between pixels", async () => {
    const { picture } = await render(6, 4, [remote("a", { x: 0.5, y: 0, width: 4, height: 4 })], {
      a: await plain(WHITE, 4, 4)
    });
    expect(picture.at(0, 2)[3]).toBeGreaterThan(100);
    expect(picture.at(0, 2)[3]).toBeLessThan(156);
    expect(picture.at(2, 2)[3]).toBe(255);
    expect(picture.at(4, 2)[3]).toBeGreaterThan(100);
    expect(picture.at(4, 2)[3]).toBeLessThan(156);
    expect(picture.at(5, 2)[3]).toBe(0);
  });

  it("draws a native layer at its own size, moved by its width", async () => {
    const offsets = [
      { width: 150, dx: 75, dy: 0 },
      { width: 120, dx: 0, dy: 21 }
    ];
    const box = { x: 0, y: 0, width: 380, height: 80 };
    const native = (key: string) => remote(key, box, { fit: "native", nativeOffsets: offsets });
    const files = {
      main: await plain(RED, 150, 78),
      sub: await plain(RED, 120, 38),
      other: await plain(RED, 100, 20)
    };
    const { picture: main } = await render(380, 80, [native("main")], files);
    expect([189, 190, 339, 340].map((x) => main.at(x, 40)[3])).toEqual([0, 255, 255, 0]);
    expect([0, 1, 78, 79].map((y) => main.at(200, y)[3])).toEqual([0, 255, 255, 0]);
    const { picture: sub } = await render(180, 80, [{ ...native("sub"), width: 180 }], files);
    expect([29, 30, 149, 150].map((x) => sub.at(x, 60)[3])).toEqual([0, 255, 255, 0]);
    expect([41, 42, 79].map((y) => sub.at(90, y)[3])).toEqual([0, 255, 255]);
    const { picture: other } = await render(380, 80, [native("other")], files);
    expect([139, 140, 239, 240].map((x) => other.at(x, 40)[3])).toEqual([0, 255, 255, 0]);
    expect([29, 30, 49, 50].map((y) => other.at(190, y)[3])).toEqual([0, 255, 255, 0]);
  });

  it("cuts off what falls outside the canvas", async () => {
    const { picture } = await render(8, 8, [remote("a", { x: -4, y: -4, width: 8, height: 8 })], {
      a: await plain(RED, 8, 8)
    });
    expectClose(picture.at(0, 0), [255, 0, 0, 255]);
    expect(picture.at(4, 4)[3]).toBe(0);
  });

  it("leaves out a missing optional layer and reads a shared layer once", async () => {
    const box = { x: 0, y: 0, width: 4, height: 4 };
    const optional = remote("gone", box);
    const optionalLayer: PictureLayer = {
      ...optional,
      source: { kind: "remote", key: "gone", regions: ["jp"], optional: true }
    };
    const { picture, complete, fetcher } = await render(
      4,
      4,
      [remote("a", box), remote("a", box, { tint: { ...RED, alpha: 1 } }), optionalLayer],
      { a: await plain(WHITE, 4, 4) }
    );
    expectClose(picture.at(2, 2), [255, 0, 0, 255]);
    // The picture says it left a layer out, so it is not cached as final.
    expect(complete).toBe(false);
    expect(
      fetcher.mock.calls.map(([request]) => request).sort((a, b) => (a.key < b.key ? -1 : 1))
    ).toEqual([
      { key: "a", region: "jp" },
      { key: "gone", region: "jp", optional: true }
    ]);
    await expect(render(4, 4, [optional], {})).rejects.toBeInstanceOf(PictureSourceMissingError);

    const found = await render(4, 4, [optionalLayer], { gone: await plain(RED, 4, 4) });
    expect(found.complete).toBe(true);
    expectClose(found.picture.at(2, 2), [255, 0, 0, 255]);
  });

  it("is complete when it draws every layer", async () => {
    const { complete } = await render(4, 4, [remote("a", { x: 0, y: 0, width: 4, height: 4 })], {
      a: await plain(RED, 4, 4)
    });
    expect(complete).toBe(true);
  });

  it("passes its signal to the fetcher and stops reading once it is aborted", async () => {
    const controller = new AbortController();
    const fetcher = vi.fn<RemoteLayerFetcher>(async ({ signal }) => {
      expect(signal).toBe(controller.signal);
      controller.abort(new Error("given up"));
      return null;
    });
    const layout: PictureLayout = {
      width: 4,
      height: 4,
      layers: [
        {
          source: { kind: "remote", key: "a", regions: ["jp", "en"] },
          x: 0,
          y: 0,
          width: 4,
          height: 4,
          fit: "fill"
        }
      ]
    };
    await expect(renderPicture(layout, fetcher, { signal: controller.signal })).rejects.toThrow(
      "given up"
    );
    // The second region is never asked once the signal is aborted.
    expect(fetcher).toHaveBeenCalledOnce();
  });
});

describe("renderPicture of an honor", () => {
  const bonds: HonorBondsSpec = {
    kind: "honor-bonds",
    region: "en",
    slot: "main",
    left: 9,
    right: 12,
    word: null,
    rarity: 4,
    level: 2,
    medal: null
  };

  it("encodes a bonds honor as WebP with alpha from two character reads", async () => {
    const character = await plain(GREEN, 160, 136);
    const fetcher = vi.fn<RemoteLayerFetcher>(async () => character);
    const body = await renderBody(getHonorLayout(bonds), fetcher);
    expect(await sharp(body).metadata()).toMatchObject({
      format: "webp",
      width: 380,
      height: 80,
      hasAlpha: true
    });
    expect(fetcher.mock.calls.map(([request]) => request)).toEqual([
      { key: "bonds_honor/character/chr_sd_09_01.webp?v=2", region: "en" },
      { key: "bonds_honor/character/chr_sd_12_01.webp?v=2", region: "en" }
    ]);
    const picture = await decode(body);
    // The rounded ends are transparent; between the characters the left half is unit 9's pink (#ff6699), the right unit 12's blue (#0077dd).
    expect(picture.at(0, 0)[3]).toBeLessThan(16);
    const [r1, , b1] = picture.at(175, 30);
    const [r2, , b2] = picture.at(205, 30);
    expect(r1).toBeGreaterThan(b1);
    expect(b2).toBeGreaterThan(r2);
  });
});

describe("bundled layer drawings", () => {
  const box = { x: 0, y: 0, width: 26, height: 20 };
  const sprite: PictureLayer = {
    source: { kind: "static", name: "honor/bonds/degree_bgColor.png" },
    ...box,
    fit: "fill"
  };
  const mask: LayerMask = {
    source: { kind: "static", name: "honor/bonds/mask_degree_sub.png" },
    ...box,
    fit: "fill"
  };
  const noRemote = vi.fn<RemoteLayerFetcher>(async () => null);

  it("draws the same layout to the same bytes again", async () => {
    const layout = getHonorLayout({
      kind: "honor-bonds",
      region: "en",
      slot: "sub",
      left: 9,
      right: 12,
      word: null,
      rarity: 3,
      level: 3,
      medal: null
    });
    const character = vi.fn<RemoteLayerFetcher>(async () => plain(GREEN, 160, 136));
    const first = await renderBody(layout, character);
    expect(await renderBody(layout, character)).toEqual(first);
  });

  it("masks a copy of a kept sprite, never the sprite itself", async () => {
    const unmasked = await renderBody({ width: 26, height: 20, layers: [sprite] }, noRemote);
    const masked = { width: 26, height: 20, layers: [{ ...sprite, masks: [mask] }] };
    const once = await renderBody(masked, noRemote);
    expect(once).not.toEqual(unmasked);
    expect(await renderBody(masked, noRemote)).toEqual(once);
    expect(await renderBody({ width: 26, height: 20, layers: [sprite] }, noRemote)).toEqual(
      unmasked
    );
    expect(noRemote).not.toHaveBeenCalled();
    expect(staticDrawings.size).toBeGreaterThan(0);
    expect(staticDrawings.size).toBeLessThanOrEqual(MAX_CACHED_DRAWINGS);
  });

  it("keeps at most its limit, dropping the one unused longest first", async () => {
    const cache = createDrawCache<string>(2);
    const draw = vi.fn(async () => "drawn");
    for (const key of ["a", "b", "c"]) await cache.get(key, draw);
    expect(cache.size).toBe(2);
    await cache.get("b", draw);
    expect(draw).toHaveBeenCalledTimes(3);
    await cache.get("a", draw);
    expect(draw).toHaveBeenCalledTimes(4);
    expect(cache.size).toBe(2);
    // "b" was used after "c", so "a" took the place of "c".
    await cache.get("b", draw);
    expect(draw).toHaveBeenCalledTimes(4);
    await cache.get("c", draw);
    expect(draw).toHaveBeenCalledTimes(5);
  });

  it("keeps drawings that differ in tint, turn or place apart", async () => {
    const draw = (extra: Partial<PictureLayer>) =>
      renderBody({ width: 26, height: 20, layers: [{ ...sprite, ...extra }] }, noRemote);
    const bodies = await Promise.all([
      draw({}),
      draw({ tint: { ...RED, alpha: 1 } }),
      draw({ tint: { ...GREEN, alpha: 1 } }),
      draw({ rotate: 180 }),
      draw({ x: sprite.x + 0.5 }),
      draw({ y: sprite.y + 1 }),
      draw({ width: sprite.width - 2 })
    ]);
    expect(new Set(bodies.map((body) => Buffer.from(body).toString("base64"))).size).toBe(
      bodies.length
    );
  });

  it("shares a first draw between concurrent uses and forgets a failed one", async () => {
    const cache = createDrawCache<string>(2);
    const draw = vi.fn(async () => "drawn");
    const first = cache.get("a", draw);
    expect(cache.get("a", draw)).toBe(first);
    await first;
    expect(draw).toHaveBeenCalledOnce();

    const failing = vi.fn(async () => {
      throw new Error("broken");
    });
    await expect(cache.get("b", failing)).rejects.toThrow("broken");
    await expect(cache.get("b", draw)).resolves.toBe("drawn");
    expect(failing).toHaveBeenCalledOnce();
  });

  it("keeps a newer draw when an evicted one of the same key fails", async () => {
    const cache = createDrawCache<string>(1);
    let fail: (error: Error) => void = () => undefined;
    const stale = cache.get(
      "a",
      () =>
        new Promise<string>((_, reject) => {
          fail = reject;
        })
    );
    await cache.get("b", async () => "b");
    const fresh = cache.get("a", async () => "fresh");
    fail(new Error("late"));
    await expect(stale).rejects.toThrow("late");
    expect(cache.get("a", async () => "again")).toBe(fresh);
  });
});
