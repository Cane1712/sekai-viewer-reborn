import type { Snippet } from "svelte";

export type BannerListCardStatusTone = "current" | "upcoming";

export type BannerListCardStatus = {
  label: string;
  tone: BannerListCardStatusTone;
};

export type BannerListCardProps = {
  /** Renders the card as a link; without it the card is a button for `onclick`. */
  href?: string;
  onclick?: (event: MouseEvent) => void;
  /** Null when the item has no banner; the card then keeps a plain sunken surface. */
  bannerSrc: string | null;
  /** Tried when the banner fails to load, such as the item's logo. */
  bannerFallbackSrc?: string;
  /** Aspect-ratio utility for the banner frame, e.g. `aspect-488/208`. */
  bannerClass?: string;
  title: string;
  /**
   * The item's ID (e.g. `#227`), shown as a muted line above the title (`LIST_CARD_ID_CLASS`).
   * Without it there is no ID line and no space for one.
   */
  idText?: string;
  /** Muted meta parts, joined with " · ". Empty parts are dropped. */
  meta?: (string | null | undefined)[];
  /** Status chip at the start of the meta line, e.g. running or upcoming. */
  status?: BannerListCardStatus | null;
  /** Content at the end of the title row, e.g. a unit icon badge. */
  trailing?: Snippet;
  /** Hides the banner and text but keeps the card geometry, e.g. behind a spoiler overlay. */
  concealed?: boolean;
  /** Covers the whole card, e.g. a spoiler overlay. */
  overlay?: Snippet;
};
