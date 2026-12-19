// What the gallery viewer layer shows. It lives in the layer's history entry with the rest of
// the stack, so it must stay plain data (structured-clonable) and is checked when read back.

export type GalleryViewItem = {
  readonly key: string;
  readonly label: string;
  /** The URLs to try, in order. */
  readonly sources: readonly string[];
};

export type GalleryState = {
  /** The item the images belong to (a card's, an event's or a gacha's name). */
  readonly title: string;
  readonly items: readonly GalleryViewItem[];
  /** The image shown first. */
  readonly index: number;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isItem = (value: unknown): value is GalleryViewItem =>
  isRecord(value) &&
  typeof value.key === "string" &&
  typeof value.label === "string" &&
  Array.isArray(value.sources) &&
  value.sources.length > 0 &&
  value.sources.every((source) => typeof source === "string");

export const isGalleryState = (value: unknown): value is GalleryState =>
  isRecord(value) &&
  typeof value.title === "string" &&
  Array.isArray(value.items) &&
  value.items.length > 0 &&
  value.items.every(isItem) &&
  Number.isInteger(value.index) &&
  (value.index as number) >= 0 &&
  (value.index as number) < value.items.length;
