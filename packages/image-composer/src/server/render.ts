import sharp, { type OverlayOptions, type Sharp } from "sharp";
import {
  getSliceColumns,
  type LayerColor,
  type LayerMask,
  type LayerSlice,
  type LayerSource,
  type PictureLayer,
  type PictureLayout,
  type PictureRegion
} from "../layout";
import { readStaticLayer } from "./static-layers";

/**
 * Reads one remote layer from one region's bucket: its bytes, or null when it is not there.
 * `optional` is set for a layer the picture may leave out, so the fetcher can be stricter about
 * what counts as "not there"; `signal`, when given, aborts the read once the render is given up.
 */
export type RemoteLayerFetcher = (
  request: Readonly<{
    key: string;
    region: PictureRegion;
    optional?: boolean;
    signal?: AbortSignal;
  }>
) => Promise<Uint8Array | null>;

export type RenderPictureOptions = Readonly<{
  /** Aborts the remote reads still to come or under way; the render then rejects. */
  signal?: AbortSignal;
}>;

export type RenderedLayout = Readonly<{
  body: Uint8Array<ArrayBuffer>;
  /**
   * False when an `optional` remote layer was in none of its regions and was left out: the
   * picture may change once the layer appears, so it must not be cached as final.
   */
  complete: boolean;
}>;

/** A remote layer is in none of its regions: the picture does not exist. */
export class PictureSourceMissingError extends Error {
  public constructor(key: string) {
    super(`No region has the layer ${key}.`);
    this.name = "PictureSourceMissingError";
  }
}

/**
 * Decoding stops at this many pixels, so a hostile or broken source cannot exhaust memory. It also
 * bounds the landscape card's `member_small` art, whose real size has not been measured.
 */
const MAX_INPUT_PIXELS = 2048 * 2048;
const TRANSPARENT = { r: 0, g: 0, b: 0, alpha: 0 };
const CHANNELS = 4;
/** Lossy WebP with alpha, chosen to keep the frame's thin lines and the icons' edges clean. */
const WEBP_OPTIONS = { quality: 85, alphaQuality: 100, effort: 4 } as const;
/**
 * Lossy WebP without alpha for an opaque layout (the landscape card: large, photo-like art under
 * a frame with opaque corners), a little lower in quality since the art dominates its bytes.
 */
const OPAQUE_WEBP_OPTIONS = { quality: 82, effort: 4 } as const;

type RawImage = Readonly<{ data: Buffer; width: number; height: number }>;

/** The bytes of a remote layer, already read; null for an `optional` layer that no region has. */
type RemoteReader = (
  source: Extract<LayerSource, { kind: "remote" }>
) => Promise<Uint8Array | null>;

/**
 * A layout's remote layers, read by `loadRemoteLayers`: each source's bytes, or null for an
 * `optional` source that no region has.
 */
export type LoadedRemoteLayers = ReadonlyMap<string, Uint8Array | null>;

const getRemoteSourceId = (source: Extract<LayerSource, { kind: "remote" }>): string =>
  `${source.optional === true ? "?" : ""}${source.regions.join(",")}|${source.key}`;

/** The remote source's bytes, or null for an `optional` one that no region has. */
const readSource = async (
  source: Extract<LayerSource, { kind: "remote" }>,
  readRemote: RemoteReader
): Promise<Uint8Array | null> => {
  const bytes = await readRemote(source);
  if (bytes !== null || source.optional === true) return bytes;
  throw new PictureSourceMissingError(source.key);
};

const toRawImage = async (image: Sharp): Promise<RawImage> => {
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

const decodeSource = (bytes: Uint8Array): Sharp =>
  sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS });

const fromRaw = (image: RawImage): Sharp =>
  sharp(image.data, { raw: { width: image.width, height: image.height, channels: CHANNELS } });

const blankImage = (width: number, height: number): RawImage => ({
  data: Buffer.alloc(width * height * CHANNELS),
  width,
  height
});

/** Copies `source` into `target` with its top-left corner at (left, top), cutting off what falls outside. */
const copyInto = (target: RawImage, source: RawImage, left: number, top: number): void => {
  const fromX = Math.max(0, -left);
  const toX = Math.min(source.width, target.width - left);
  if (toX <= fromX) return;
  for (let y = Math.max(0, -top); y < Math.min(source.height, target.height - top); y++) {
    source.data.copy(
      target.data,
      ((top + y) * target.width + left + fromX) * CHANNELS,
      (y * source.width + fromX) * CHANNELS,
      (y * source.width + toX) * CHANNELS
    );
  }
};

/** An image placed on the canvas: its top-left corner in canvas pixels. */
type PlacedImage = Readonly<{ image: RawImage; left: number; top: number }>;

/** Draws a horizontally sliced source into `width`×`height` pixels, `scale` canvas pixels each. */
const drawSliced = async (
  bytes: Uint8Array,
  slice: LayerSlice,
  boxWidth: number,
  width: number,
  height: number,
  scale: number
): Promise<RawImage> => {
  const { width: sourceWidth = 0, height: sourceHeight = 0 } = await decodeSource(bytes).metadata();
  const image = blankImage(width, height);
  for (const column of getSliceColumns(sourceWidth, slice, 0, boxWidth)) {
    const left = Math.round(column.x * scale);
    const columnWidth = Math.round((column.x + column.width) * scale) - left;
    if (columnWidth <= 0) continue;
    // A centre-less source's seam column starts half a pixel early (`getSliceColumns`); flooring
    // it stretches the whole pixel left of the seam instead of a blend of the two either side.
    // Harmless: the only bundled sprite without a centre, `degree_bgBase` (52 + 52), has columns
    // 51 and 52 within 1/255 of each other in every channel.
    const sourceX = Math.min(sourceWidth - 1, Math.max(0, Math.floor(column.sourceX)));
    const part = await toRawImage(
      decodeSource(bytes)
        .extract({
          left: sourceX,
          top: 0,
          width: Math.min(sourceWidth - sourceX, Math.max(1, Math.round(column.sourceWidth))),
          height: sourceHeight
        })
        .resize(columnWidth, height, { fit: "fill" })
    );
    copyInto(image, part, left, 0);
  }
  return image;
};

/** Multiplies every pixel by `color`, as Unity's `Graphic.color` does. */
const tintImage = (image: RawImage, color: LayerColor): void => {
  const factors = [color.r / 255, color.g / 255, color.b / 255, color.alpha];
  for (let index = 0; index < image.data.length; index++) {
    image.data[index] = Math.round(image.data[index]! * factors[index % CHANNELS]!);
  }
};

/** Turns the image half a turn: the pixel order reversed. */
const rotateHalfTurn = (image: RawImage): RawImage => {
  const data = Buffer.alloc(image.data.length);
  const pixels = image.width * image.height;
  for (let index = 0; index < pixels; index++) {
    image.data.copy(
      data,
      (pixels - 1 - index) * CHANNELS,
      index * CHANNELS,
      (index + 1) * CHANNELS
    );
  }
  return { ...image, data };
};

/** Canvas pixels are drawn this many times finer for a box at fractional coordinates. */
const SUPERSAMPLING = 4;

type DrawnBox = Pick<PictureLayer, "x" | "y" | "width" | "height">;

const isPixelBox = (box: DrawnBox): boolean =>
  [box.x, box.y, box.width, box.height].every(Number.isInteger);

/**
 * The box a `native` layer covers: the source's own size, centred on the layer box's centre and
 * moved by the offset for the source's width.
 */
const getNativeBox = async (
  layer: DrawnBox & Pick<PictureLayer, "nativeOffsets">,
  bytes: Uint8Array
): Promise<DrawnBox> => {
  const { width = 0, height = 0 } = await decodeSource(bytes).metadata();
  const offset = layer.nativeOffsets?.find((entry) => entry.width === width);
  return {
    x: layer.x + layer.width / 2 + (offset?.dx ?? 0) - width / 2,
    y: layer.y + layer.height / 2 + (offset?.dy ?? 0) - height / 2,
    width,
    height
  };
};

/**
 * Fits a source into its box and places it: on whole pixels directly, at a fractional box drawn
 * `SUPERSAMPLING` times finer, moved by its fraction, then scaled down to whole pixels.
 */
const drawSource = async (
  layer: Pick<
    PictureLayer,
    "x" | "y" | "width" | "height" | "fit" | "slice" | "rotate" | "tint" | "nativeOffsets"
  >,
  bytes: Uint8Array
): Promise<PlacedImage> => {
  const box = layer.fit === "native" ? await getNativeBox(layer, bytes) : layer;
  const scale = isPixelBox(box) ? 1 : SUPERSAMPLING;
  const width = Math.max(1, Math.round(box.width * scale));
  const height = Math.max(1, Math.round(box.height * scale));
  let image: RawImage;
  if (layer.fit === "slice") {
    image = await drawSliced(
      bytes,
      layer.slice ?? { left: 0, right: 0 },
      box.width,
      width,
      height,
      scale
    );
  } else {
    image = await toRawImage(
      decodeSource(bytes).resize(width, height, {
        fit: layer.fit === "native" ? "fill" : layer.fit,
        background: TRANSPARENT
      })
    );
  }
  if (layer.tint !== undefined) tintImage(image, layer.tint);
  if (layer.rotate === 180) image = rotateHalfTurn(image);
  if (scale === 1) return { image, left: box.x, top: box.y };

  const left = Math.floor(box.x);
  const top = Math.floor(box.y);
  const fine = blankImage(
    (Math.ceil(box.x + box.width) - left) * scale,
    (Math.ceil(box.y + box.height) - top) * scale
  );
  copyInto(fine, image, Math.round((box.x - left) * scale), Math.round((box.y - top) * scale));
  return {
    image: await toRawImage(
      fromRaw(fine).resize(fine.width / scale, fine.height / scale, {
        fit: "fill",
        kernel: "linear"
      })
    ),
    left,
    top
  };
};

/** Drawn bundled layers and mask planes one process keeps (`createDrawCache`). */
export const MAX_CACHED_DRAWINGS = 1024;

/**
 * At most `maxEntries` drawings by key, the one unused longest dropped first. A drawing is kept as
 * its promise, so concurrent first uses share one draw; a rejected one is dropped. A kept drawing is
 * shared by every render that uses it, so it must only be read, never written.
 */
export const createDrawCache = <T>(maxEntries: number) => {
  const entries = new Map<string, Promise<T>>();
  return {
    get size(): number {
      return entries.size;
    },
    get: (key: string, draw: () => Promise<T>): Promise<T> => {
      const kept = entries.get(key);
      if (kept !== undefined) {
        // Moved to the end: the first entry is always the one unused longest.
        entries.delete(key);
        entries.set(key, kept);
        return kept;
      }
      const drawing = draw();
      entries.set(key, drawing);
      if (entries.size > maxEntries) entries.delete(entries.keys().next().value!);
      drawing.catch(() => {
        if (entries.get(key) === drawing) entries.delete(key);
      });
      return drawing;
    }
  };
};

/**
 * Bundled layers as drawn by `drawSource`: the same sprite in the same box is the same pixels in
 * every picture, so each is decoded and fitted once while it is kept. The box is part of the key and
 * a bonds honor's backgrounds are tinted per unit, so the pictures together use several hundred
 * drawings, most of them a thumbnail's size or smaller; past the cap the ones unused longest are
 * drawn again when next needed.
 */
export const staticDrawings = createDrawCache<PlacedImage>(MAX_CACHED_DRAWINGS);

/** A bundled sprite in its box: a layer or a mask. */
type StaticDrawing = Parameters<typeof drawSource>[0] & {
  source: Extract<LayerSource, { kind: "static" }>;
};

/** Every value that decides the pixels `drawSource` draws a bundled sprite with. */
const getStaticDrawingKey = (layer: StaticDrawing): string =>
  JSON.stringify([
    layer.source.name,
    layer.x,
    layer.y,
    layer.width,
    layer.height,
    layer.fit,
    layer.slice,
    layer.rotate,
    layer.tint,
    layer.nativeOffsets
  ]);

/** `drawSource` of a bundled sprite, kept in `staticDrawings`: shared, so read only. */
const drawStaticSource = (layer: StaticDrawing): Promise<PlacedImage> =>
  staticDrawings.get(getStaticDrawingKey(layer), () =>
    drawSource(layer, readStaticLayer(layer.source.name))
  );

/** The layer's image at its place, or null for a missing `optional` layer; shared when bundled. */
const drawLayerImage = async (
  layer: PictureLayer,
  readRemote: RemoteReader
): Promise<PlacedImage | null> => {
  const { source } = layer;
  if (source.kind === "solid" && !isPixelBox(layer)) {
    // A fractional box: one pixel of the colour stretched over it, drawn like a sprite.
    const pixel = await sharp({
      create: { width: 1, height: 1, channels: CHANNELS, background: source.color }
    })
      .png()
      .toBuffer();
    return drawSource({ ...layer, fit: "fill" }, pixel);
  }
  if (source.kind === "solid") {
    const image = await toRawImage(
      sharp({
        create: {
          width: layer.width,
          height: layer.height,
          channels: CHANNELS,
          background: source.color
        }
      })
    );
    return { image, left: layer.x, top: layer.y };
  }
  if (source.kind === "static") return drawStaticSource({ ...layer, source });
  const bytes = await readSource(source, readRemote);
  return bytes === null ? null : drawSource(layer, bytes);
};

/** Mask planes by masks and canvas size (`drawMaskAlpha`): shared, so read only. */
export const maskAlphaPlanes = createDrawCache<Float32Array>(MAX_CACHED_DRAWINGS);

/** The opacity the layer's masks leave at each canvas pixel, row by row; shared, so read only. */
const drawMaskAlpha = (
  masks: readonly LayerMask[],
  width: number,
  height: number
): Promise<Float32Array> =>
  maskAlphaPlanes.get(JSON.stringify([masks, width, height]), async () => {
    const alpha = new Float32Array(width * height).fill(1);
    for (const mask of masks) {
      const placed = await drawStaticSource(mask);
      const plane = blankImage(width, height);
      copyInto(plane, placed.image, placed.left, placed.top);
      for (let index = 0; index < alpha.length; index++) {
        alpha[index]! *= plane.data[index * CHANNELS + CHANNELS - 1]! / 255;
      }
    }
    return alpha;
  });

/**
 * A copy of the image with its alpha multiplied by the masks'; outside the canvas nothing shows.
 * The placed image may be a shared drawing (`staticDrawings`), so it is left as it is.
 */
const applyMasks = (
  placed: PlacedImage,
  alpha: Float32Array,
  canvasWidth: number,
  canvasHeight: number
): PlacedImage => {
  const { left, top } = placed;
  const image = { ...placed.image, data: Buffer.from(placed.image.data) };
  for (let y = 0; y < image.height; y++) {
    for (let x = 0; x < image.width; x++) {
      const canvasX = left + x;
      const canvasY = top + y;
      const inside =
        canvasX >= 0 && canvasX < canvasWidth && canvasY >= 0 && canvasY < canvasHeight;
      const index = (y * image.width + x) * CHANNELS + CHANNELS - 1;
      image.data[index] = inside
        ? Math.round(image.data[index]! * alpha[canvasY * canvasWidth + canvasX]!)
        : 0;
    }
  }
  return { image, left, top };
};

/** The part of a placed image inside `width`×`height` from the origin, or null when none is. */
const clipToCanvas = (placed: PlacedImage, width: number, height: number): PlacedImage | null => {
  const { image, left, top } = placed;
  if (left >= 0 && top >= 0 && left + image.width <= width && top + image.height <= height) {
    return placed;
  }
  const clipLeft = Math.max(0, left);
  const clipTop = Math.max(0, top);
  const clipWidth = Math.min(width, left + image.width) - clipLeft;
  const clipHeight = Math.min(height, top + image.height) - clipTop;
  if (clipWidth <= 0 || clipHeight <= 0) return null;
  const clipped = blankImage(clipWidth, clipHeight);
  copyInto(clipped, image, left - clipLeft, top - clipTop);
  return { image: clipped, left: clipLeft, top: clipTop };
};

const toOverlay = (image: RawImage, left: number, top: number): OverlayOptions => ({
  input: image.data,
  raw: { width: image.width, height: image.height, channels: CHANNELS },
  left,
  top
});

/** The layer's overlay, null when it falls outside the canvas, or "omitted" for a missing optional layer. */
const drawLayer = async (
  layer: PictureLayer,
  layout: PictureLayout,
  readRemote: RemoteReader
): Promise<OverlayOptions | null | "omitted"> => {
  let drawn = await drawLayerImage(layer, readRemote);
  if (drawn === null) return "omitted";
  if (layer.masks !== undefined && layer.masks.length > 0) {
    drawn = applyMasks(
      drawn,
      await drawMaskAlpha(layer.masks, layout.width, layout.height),
      layout.width,
      layout.height
    );
  }
  const placed = clipToCanvas(drawn, layout.width, layout.height);
  return placed === null ? null : toOverlay(placed.image, placed.left, placed.top);
};

/**
 * What an `opaque` layout's encoder puts under any pixel that is not fully opaque. The opaque
 * layouts (landscape, deck, slim deck, gacha result) cover every canvas pixel with art that is
 * cover-fitted to the whole canvas under a frame with opaque corners (the render tests check
 * full coverage), so with opaque art nothing shows through. Some `member_cutout` art is RGBA
 * with an alpha of 235 or more, though: such a pixel moves up to 20/255 (8 %) toward this
 * colour. White, because the art is bright illustration: lifting it toward white is barely
 * visible, while black would dim it to a muddy grey.
 */
const OPAQUE_BACKGROUND = { r: 255, g: 255, b: 255 } as const;

/**
 * Reads a layout's remote layers, concurrently, each from its regions in order and once however
 * many layers draw it. Settles only once every read has settled, so no read outlives it; rejects
 * with the first failure in layer order, with `PictureSourceMissingError` for a required layer no
 * region has, or with the signal's reason once it is aborted.
 */
export const loadRemoteLayers = async (
  layout: PictureLayout,
  fetchRemoteLayer: RemoteLayerFetcher,
  { signal }: RenderPictureOptions = {}
): Promise<LoadedRemoteLayers> => {
  const reads = new Map<string, Promise<Uint8Array | null>>();
  for (const { source } of layout.layers) {
    if (source.kind !== "remote") continue;
    const id = getRemoteSourceId(source);
    if (reads.has(id)) continue;
    const optional = source.optional === true;
    reads.set(
      id,
      (async () => {
        for (const region of source.regions) {
          signal?.throwIfAborted();
          const bytes = await fetchRemoteLayer({
            key: source.key,
            region,
            ...(optional ? { optional } : {}),
            ...(signal === undefined ? {} : { signal })
          });
          if (bytes !== null) return bytes;
        }
        if (optional) return null;
        throw new PictureSourceMissingError(source.key);
      })()
    );
  }
  const settled = await Promise.allSettled(reads.values());
  const failed = settled.find((result) => result.status === "rejected");
  if (failed !== undefined) throw failed.reason;
  signal?.throwIfAborted();
  const ids = [...reads.keys()];
  return new Map(
    settled.map((result, index) => [
      ids[index]!,
      result.status === "fulfilled" ? result.value : null
    ])
  );
};

/**
 * Draws a layout from its remote layers already read, bottom layer first, and encodes it as lossy
 * WebP, with alpha unless the layout is `opaque` (then any pixel not fully opaque is flattened onto
 * `OPAQUE_BACKGROUND`). Layers are resized concurrently; bundled layers and mask planes are drawn
 * once and shared (`staticDrawings`, `maskAlphaPlanes`), remote layers every time. `complete` is
 * false when an optional layer was left out.
 */
export const composePicture = async (
  layout: PictureLayout,
  remoteLayers: LoadedRemoteLayers
): Promise<RenderedLayout> => {
  const readRemote: RemoteReader = async (source) =>
    remoteLayers.get(getRemoteSourceId(source)) ?? null;
  const drawn = await Promise.all(
    layout.layers.map((layer) => drawLayer(layer, layout, readRemote))
  );
  // Composited to raw pixels first: in one sharp pipeline `flatten` would apply to the empty
  // input, before the composite.
  const canvas = await toRawImage(
    sharp({
      create: {
        width: layout.width,
        height: layout.height,
        channels: CHANNELS,
        background: TRANSPARENT
      }
    }).composite(
      drawn.filter(
        (overlay): overlay is OverlayOptions => overlay !== null && overlay !== "omitted"
      )
    )
  );
  const picture = fromRaw(canvas);
  const encoded = await (
    layout.opaque === true
      ? picture.flatten({ background: OPAQUE_BACKGROUND }).webp(OPAQUE_WEBP_OPTIONS)
      : picture.webp(WEBP_OPTIONS)
  ).toBuffer();
  return { body: new Uint8Array(encoded), complete: !drawn.includes("omitted") };
};

/** Reads a layout's remote layers (`loadRemoteLayers`), then draws it (`composePicture`). */
export const renderPicture = async (
  layout: PictureLayout,
  fetchRemoteLayer: RemoteLayerFetcher,
  options: RenderPictureOptions = {}
): Promise<RenderedLayout> =>
  composePicture(layout, await loadRemoteLayers(layout, fetchRemoteLayer, options));
