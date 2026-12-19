// The gallery's labels and the image viewer's zoom and pan arithmetic.
import type { GalleryImage, GalleryKind } from "@platform/sekai-domain";
import type { NeoText } from "#lib/i18n/runtime.js";

const kindName = (text: NeoText, kind: GalleryKind): string => {
  switch (kind) {
    case "full":
      return text.t("gallery.kind.full");
    case "small":
      return text.t("gallery.kind.small");
    case "thumbnail":
      return text.t("gallery.kind.thumbnail");
    case "cutout":
      return text.t("gallery.kind.cutout");
    case "cutoutTrimmed":
      return text.t("gallery.kind.cutoutTrimmed");
    case "gachaArt":
      return text.t("gallery.kind.gachaArt");
    case "banner":
      return text.t("gallery.kind.banner");
    case "logo":
      return text.t("gallery.kind.logo");
    case "background":
      return text.t("gallery.kind.background");
    case "character":
      return text.t("gallery.kind.character");
  }
};

/**
 * "Full art · Trained": the training state only when the gallery has both (a card that cannot
 * train, or comes trained, has one state, which needs no word).
 */
export const galleryLabel = (
  text: NeoText,
  image: Pick<GalleryImage, "kind" | "trained">,
  withState: boolean
): string =>
  withState && image.trained !== null
    ? `${kindName(text, image.kind)} · ${text.t(image.trained ? "card.trained" : "card.untrained")}`
    : kindName(text, image.kind);

/** A downloaded file's name: the asset's path after its bucket, `/` as `_`. */
export const downloadName = (src: string): string => {
  const parts = new URL(src, "https://local.invalid").pathname.split("/").filter(Boolean);
  const bucket = parts.findIndex((part) => part.startsWith("sekai-"));
  const path = bucket >= 0 && bucket < parts.length - 1 ? parts.slice(bucket + 1) : parts.slice(-1);
  return path.join("_") || "image";
};

/** The viewer's zoom (1: the image fits the stage) and offset from the stage's centre, in px. */
export type Pan = { readonly zoom: number; readonly x: number; readonly y: number };
export type Size = { readonly w: number; readonly h: number };

export const FIT: Pan = { zoom: 1, x: 0, y: 0 };

/** How far the image is scaled to fit the stage; small images grow at most twice. */
export const fitScale = (natural: Size, stage: Size): number =>
  natural.w > 0 && natural.h > 0 && stage.w > 0 && stage.h > 0
    ? Math.min(stage.w / natural.w, stage.h / natural.h, 2)
    : 1;

/** The zoom that shows the image pixel for pixel, at least twice the fit and at most `max`. */
export const closeUpZoom = (fit: number, max: number): number =>
  Math.min(max, Math.max(2, 1 / fit));

/** The most the viewer zooms in: 4× the fit, or twice the image's own size if more. */
export const maxZoom = (fit: number): number => Math.max(4, 2 / fit);

/** Zooms to `zoom`, keeping the point (`px`, `py`, from the stage's centre) where it is. */
export const zoomAt = (pan: Pan, zoom: number, px: number, py: number): Pan => {
  const k = zoom / pan.zoom;
  return { zoom, x: px - k * (px - pan.x), y: py - k * (py - pan.y) };
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Keeps a zoomed image over the stage: an image larger than the stage pans only as far as its
 * edges; a smaller one stays centred. `size` is the image's fitted size.
 */
export const clampPan = (pan: Pan, size: Size, stage: Size, max: number): Pan => {
  const zoom = clamp(pan.zoom, 1, max);
  const limitX = Math.max(0, (size.w * zoom - stage.w) / 2);
  const limitY = Math.max(0, (size.h * zoom - stage.h) / 2);
  return { zoom, x: clamp(pan.x, -limitX, limitX), y: clamp(pan.y, -limitY, limitY) };
};

/** A sideways swipe's step: 1 (next) for a swipe left, -1 (previous) for one right, else 0. */
export const swipeStep = (dx: number, dy: number): -1 | 0 | 1 =>
  Math.abs(dx) >= 50 && Math.abs(dx) > 1.5 * Math.abs(dy) ? (dx < 0 ? 1 : -1) : 0;
