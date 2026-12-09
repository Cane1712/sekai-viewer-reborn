import type { ImageRetryPolicy } from "./image-retry/index";

/** One named image of a gallery. */
export type GalleryDialogItem = {
  /** Stable identity within the gallery. */
  key: string;
  /** Visible name, e.g. "Background". */
  label: string;
  /** Optional second word shown as a chip, e.g. "Trained". */
  detail?: string;
  src: string;
  /** Tried when `src` fails, as in `AssetImage`. */
  fallbackSrc?: string;
  alt: string;
};

export type GalleryDialogLabels = {
  close: string;
  previous: string;
  next: string;
  download: string;
  openInNewWindow: string;
  /** Accessible name of the thumbnail strip. */
  thumbnails: string;
  /** Shown in place of an image that could not load. */
  unavailable: string;
  /** Shown while `loading` is true. */
  loading: string;
  /** Shown when there is no image to show. */
  empty: string;
};

export type GalleryDialogProps = {
  open?: boolean;
  /** The dialog heading, e.g. the item's name. */
  title: string;
  /** Small line above the heading, e.g. "Gallery". */
  eyebrow?: string;
  items: GalleryDialogItem[];
  /** True while the caller is still finding out which images exist. */
  loading?: boolean;
  /** Download formats offered per image (the extension is swapped); none offers a plain download. */
  formatOptions?: string[];
  labels: GalleryDialogLabels;
  retryPolicy?: ImageRetryPolicy;
};
