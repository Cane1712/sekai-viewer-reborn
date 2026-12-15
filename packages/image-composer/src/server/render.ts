import sharp, { type OverlayOptions, type Sharp } from "sharp";
import type {
  DropShadow,
  LayerSource,
  PictureLayer,
  PictureLayout,
  PictureRegion
} from "../layout";
import { readStaticLayer } from "./static-layers";

/** Reads one remote layer from one region's bucket: its bytes, or null when it is not there. */
export type RemoteLayerFetcher = (
  request: Readonly<{ key: string; region: PictureRegion }>
) => Promise<Uint8Array | null>;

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

const readSource = async (
  source: Extract<LayerSource, { kind: "static" | "remote" }>,
  fetchRemoteLayer: RemoteLayerFetcher
): Promise<Uint8Array> => {
  if (source.kind === "static") return readStaticLayer(source.name);
  for (const region of source.regions) {
    const bytes = await fetchRemoteLayer({ key: source.key, region });
    if (bytes !== null) return bytes;
  }
  throw new PictureSourceMissingError(source.key);
};

const toRawImage = async (image: Sharp): Promise<RawImage> => {
  const { data, info } = await image.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
};

const resizeLayer = (layer: PictureLayer, bytes: Uint8Array): Promise<RawImage> =>
  toRawImage(
    sharp(bytes, { limitInputPixels: MAX_INPUT_PIXELS }).resize(layer.width, layer.height, {
      fit: layer.fit,
      background: TRANSPARENT
    })
  );

/** The layer's image, exactly the size of its box. */
const drawLayerImage = async (
  layer: PictureLayer,
  fetchRemoteLayer: RemoteLayerFetcher
): Promise<RawImage> => {
  const { source } = layer;
  if (source.kind === "solid") {
    return toRawImage(
      sharp({
        create: {
          width: layer.width,
          height: layer.height,
          channels: CHANNELS,
          background: source.color
        }
      })
    );
  }
  return resizeLayer(layer, await readSource(source, fetchRemoteLayer));
};

const getShadowPadding = (shadow: DropShadow): number => Math.ceil(shadow.sigma * 3);

/** Room around the canvas for shadows that fall outside their layer's box. */
const getCanvasMargin = (layout: PictureLayout): number =>
  Math.max(
    0,
    ...layout.layers.flatMap((layer) =>
      layer.shadows.map(
        (shadow) =>
          getShadowPadding(shadow) + Math.ceil(Math.max(Math.abs(shadow.dx), Math.abs(shadow.dy)))
      )
    )
  );

const toOverlay = (image: RawImage, left: number, top: number): OverlayOptions => ({
  input: image.data,
  raw: { width: image.width, height: image.height, channels: CHANNELS },
  left,
  top
});

/** A black copy of the image's alpha at `opacity`, blurred like CSS `drop-shadow()`. */
const drawShadow = async (
  image: RawImage,
  shadow: DropShadow,
  left: number,
  top: number
): Promise<OverlayOptions> => {
  const silhouette = Buffer.alloc(image.data.length);
  for (let index = CHANNELS - 1; index < image.data.length; index += CHANNELS) {
    silhouette[index] = Math.round(image.data[index]! * shadow.opacity);
  }
  const padding = getShadowPadding(shadow);
  const blurred = await toRawImage(
    sharp(silhouette, { raw: { width: image.width, height: image.height, channels: CHANNELS } })
      .extend({
        top: padding,
        bottom: padding,
        left: padding,
        right: padding,
        background: TRANSPARENT
      })
      .blur(shadow.sigma)
  );
  return toOverlay(
    blurred,
    Math.round(left - padding + shadow.dx),
    Math.round(top - padding + shadow.dy)
  );
};

const drawLayer = async (
  layer: PictureLayer,
  margin: number,
  fetchRemoteLayer: RemoteLayerFetcher
): Promise<OverlayOptions[]> => {
  const image = await drawLayerImage(layer, fetchRemoteLayer);
  const left = layer.x + margin;
  const top = layer.y + margin;
  const shadows = await Promise.all(
    layer.shadows.map((shadow) => drawShadow(image, shadow, left, top))
  );
  return [...shadows, toOverlay(image, left, top)];
};

/**
 * Draws a layout, bottom layer first, and encodes it as lossy WebP, with alpha unless the layout
 * is `opaque` (then any pixel left transparent becomes black). Layers are read and resized
 * concurrently; a remote layer is read from its regions in order.
 */
export const renderPicture = async (
  layout: PictureLayout,
  fetchRemoteLayer: RemoteLayerFetcher
): Promise<Uint8Array<ArrayBuffer>> => {
  const margin = getCanvasMargin(layout);
  const layers = await Promise.all(
    layout.layers.map((layer) => drawLayer(layer, margin, fetchRemoteLayer))
  );
  const canvas = await toRawImage(
    sharp({
      create: {
        width: layout.width + margin * 2,
        height: layout.height + margin * 2,
        channels: CHANNELS,
        background: TRANSPARENT
      }
    }).composite(layers.flat())
  );
  const picture = sharp(canvas.data, {
    raw: { width: canvas.width, height: canvas.height, channels: CHANNELS }
  }).extract({ left: margin, top: margin, width: layout.width, height: layout.height });
  const body = await (
    layout.opaque === true
      ? picture.flatten({ background: { r: 0, g: 0, b: 0 } }).webp(OPAQUE_WEBP_OPTIONS)
      : picture.webp(WEBP_OPTIONS)
  ).toBuffer();
  return new Uint8Array(body);
};
